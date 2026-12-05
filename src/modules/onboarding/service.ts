import type { Db } from '../../db/client.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { CommunityStatus, Member } from '../../generated/prisma/client.js';

/**
 * Parcours d'arrivée : enregistrement, choix visiteur / joueur, acceptation du règlement.
 * Logique métier pure côté Discord : ce service ne touche qu'à la base. Les rôles Discord sont appliqués
 * par la couche bot à partir du statut renvoyé.
 */
export class OnboardingService {
  constructor(private readonly db: Db) {}

  /** Arrivée sur le serveur (ou retour d'un ancien membre). */
  async registerArrival(input: { discordId: string; username: string; joinedAt: Date }): Promise<{
    member: Member;
    returning: boolean;
  }> {
    const existing = await this.db.member.findUnique({ where: { discordId: input.discordId } });
    if (!existing) {
      const member = await this.db.member.create({ data: { ...input } });
      await this.audit('SYSTEME', null, 'arrivee', input.discordId);
      return { member, returning: false };
    }
    // Retour : Discord retire les rôles au départ, le parcours reprend donc au choix.
    // L'historique (règlements acceptés, départs) est conservé.
    const member = await this.db.member.update({
      where: { id: existing.id },
      data: {
        username: input.username,
        joinedAt: input.joinedAt,
        inGuild: true,
        leftAt: null,
        status: 'NOUVEAU',
        step: 'CHOIX',
        welcomeMessageId: null,
      },
    });
    await this.audit('SYSTEME', null, 'retour', input.discordId);
    return { member, returning: true };
  }

  /** Garantit qu'un membre existe (ex. arrivé pendant que le bot était éteint). */
  async ensureMember(input: { discordId: string; username: string; joinedAt: Date }): Promise<Member> {
    return this.db.member.upsert({
      where: { discordId: input.discordId },
      create: { ...input },
      update: { username: input.username, inGuild: true },
    });
  }

  /** Enregistre un membre déjà présent avant l'installation du bot, sans le faire repasser par l'accueil. */
  async importExisting(input: {
    discordId: string;
    username: string;
    joinedAt: Date;
    status: CommunityStatus;
  }): Promise<boolean> {
    const existing = await this.db.member.findUnique({ where: { discordId: input.discordId } });
    if (existing) return false;
    await this.db.member.create({
      data: { ...input, step: input.status === 'MEMBRE' ? 'TERMINE' : 'CHOIX' },
    });
    return true;
  }

  async setWelcomeMessage(discordId: string, messageId: string | null): Promise<void> {
    await this.db.member.updateMany({ where: { discordId }, data: { welcomeMessageId: messageId } });
  }

  /** « Non » : simple visiteur. Sans effet sur un membre déjà validé. */
  async chooseVisitor(discordId: string): Promise<{ status: CommunityStatus; changed: boolean }> {
    const member = await this.require(discordId);
    if (member.status === 'MEMBRE' || member.status === 'CANDIDAT') {
      return { status: member.status, changed: false };
    }
    await this.db.member.update({ where: { id: member.id }, data: { status: 'VISITEUR', step: 'CHOIX' } });
    if (member.status !== 'VISITEUR') await this.audit('MEMBRE', discordId, 'choix_visiteur', discordId);
    return { status: 'VISITEUR', changed: member.status !== 'VISITEUR' };
  }

  /**
   * « Oui » : candidat joueur. Reprend le parcours là où il s'était arrêté.
   * Si la version actuelle du règlement est déjà acceptée, on passe directement à l'étape suivante.
   */
  async choosePlayer(discordId: string, rulesVersion: string): Promise<{ status: CommunityStatus; step: Member['step'] }> {
    const member = await this.require(discordId);
    if (member.status === 'MEMBRE') return { status: 'MEMBRE', step: member.step };

    const accepted = await this.hasAcceptedRules(member.id, rulesVersion);
    const step = member.status === 'CANDIDAT' && member.step !== 'CHOIX' && member.step !== 'REGLEMENT'
      ? member.step
      : accepted
        ? 'PRESENTATION'
        : 'REGLEMENT';
    await this.db.member.update({ where: { id: member.id }, data: { status: 'CANDIDAT', step } });
    if (member.status !== 'CANDIDAT') await this.audit('MEMBRE', discordId, 'choix_joueur', discordId);
    return { status: 'CANDIDAT', step };
  }

  /**
   * Acceptation EXPLICITE du règlement (clic sur « J'accepte »). Une lecture seule ne vaut jamais acceptation.
   * Idempotent : un double clic n'enregistre qu'une acceptation.
   */
  async acceptRules(discordId: string, rulesVersion: string): Promise<'acceptee' | 'deja_acceptee' | 'pas_candidat'> {
    const member = await this.require(discordId);
    if (member.status !== 'CANDIDAT') return 'pas_candidat';
    try {
      await this.db.rulesAcceptance.create({ data: { memberId: member.id, version: rulesVersion } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return 'deja_acceptee';
      throw error;
    }
    await this.db.member.updateMany({
      where: { id: member.id, step: { in: ['CHOIX', 'REGLEMENT'] } },
      data: { step: 'PRESENTATION' },
    });
    await this.audit('MEMBRE', discordId, 'reglement_accepte', discordId, { version: rulesVersion });
    return 'acceptee';
  }

  async hasAcceptedRules(memberId: string, rulesVersion: string): Promise<boolean> {
    const found = await this.db.rulesAcceptance.findUnique({
      where: { memberId_version: { memberId, version: rulesVersion } },
    });
    return found !== null;
  }

  async getMember(discordId: string): Promise<Member | null> {
    return this.db.member.findUnique({ where: { discordId } });
  }

  private async require(discordId: string): Promise<Member> {
    const member = await this.db.member.findUnique({ where: { discordId } });
    if (!member) throw new Error(`Membre inconnu : ${discordId}`);
    return member;
  }

  private async audit(
    actorType: 'SYSTEME' | 'STAFF' | 'MEMBRE',
    actorDiscordId: string | null,
    action: string,
    targetDiscordId: string,
    details?: Prisma.InputJsonValue,
  ): Promise<void> {
    await this.db.auditLog.create({
      data: { actorType, actorDiscordId, action, targetDiscordId, ...(details !== undefined ? { details } : {}) },
    });
  }
}

/** Statut communautaire déduit des rôles Discord actuels (pour les membres déjà présents). */
export function statusFromRoles(roleNames: readonly string[], normalize: (s: string) => string): CommunityStatus {
  const names = new Set(roleNames.map(normalize));
  const staff = ['fondateur', 'administrateur', 'moderateur', 'recruteur'];
  if (names.has('membre') || staff.some((s) => names.has(s))) return 'MEMBRE';
  if (names.has('candidat')) return 'CANDIDAT';
  if (names.has('visiteur')) return 'VISITEUR';
  return 'NOUVEAU';
}
