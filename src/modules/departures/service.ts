import type { Db } from '../../db/client.js';
import type { Departure } from '../../generated/prisma/client.js';

export const MAX_REASON_LENGTH = 500;

/**
 * Départs du serveur Discord.
 * Un départ ne supprime jamais de personnage, de donnée RP, d'historique ni d'achat, et ne déclenche aucune
 * sanction : il est seulement enregistré et signalé au staff.
 */
export class DepartureService {
  constructor(private readonly db: Db) {}

  async registerDeparture(input: {
    discordId: string;
    username: string;
    roles: readonly string[];
    leftAt: Date;
    detectedOnStartup?: boolean;
  }): Promise<{ departure: Departure; joinedAt: Date | null }> {
    const member = await this.db.member.upsert({
      where: { discordId: input.discordId },
      create: {
        discordId: input.discordId,
        username: input.username,
        joinedAt: input.leftAt,
        inGuild: false,
        leftAt: input.leftAt,
      },
      update: { username: input.username, inGuild: false, leftAt: input.leftAt, welcomeMessageId: null },
    });
    const departure = await this.db.departure.create({
      data: {
        memberId: member.id,
        leftAt: input.leftAt,
        username: input.username,
        roles: [...input.roles],
        detectedOnStartup: input.detectedOnStartup ?? false,
      },
    });
    await this.db.auditLog.create({
      data: {
        actorType: 'SYSTEME',
        action: 'depart',
        targetDiscordId: input.discordId,
        details: { departureId: departure.id, detectedOnStartup: departure.detectedOnStartup },
      },
    });
    return { departure, joinedAt: member.joinedAt };
  }

  async setMessageId(departureId: string, messageId: string): Promise<void> {
    await this.db.departure.update({ where: { id: departureId }, data: { messageId } });
  }

  /** Motif ajouté par un membre du staff autorisé (permission vérifiée par l'appelant). Historisé. */
  async setReason(departureId: string, reason: string, staffDiscordId: string): Promise<Departure | null> {
    const clean = reason.trim().slice(0, MAX_REASON_LENGTH);
    if (clean === '') return null;
    const existing = await this.db.departure.findUnique({ where: { id: departureId }, include: { member: true } });
    if (!existing) return null;
    const updated = await this.db.departure.update({
      where: { id: departureId },
      data: { reason: clean, reasonByDiscordId: staffDiscordId, reasonAt: new Date() },
    });
    await this.db.auditLog.create({
      data: {
        actorType: 'STAFF',
        actorDiscordId: staffDiscordId,
        action: existing.reason ? 'depart_motif_modifie' : 'depart_motif_ajoute',
        targetDiscordId: existing.member.discordId,
        details: { departureId, previous: existing.reason, reason: clean },
      },
    });
    return updated;
  }

  /** Membres que la base croit présents mais qui ne sont plus sur le serveur (départs pendant une panne). */
  async findMissing(presentDiscordIds: ReadonlySet<string>): Promise<{ discordId: string; username: string }[]> {
    const inGuild = await this.db.member.findMany({ where: { inGuild: true }, select: { discordId: true, username: true } });
    return inGuild.filter((m) => !presentDiscordIds.has(m.discordId));
  }
}
