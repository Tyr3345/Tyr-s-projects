import type { Db } from '../../db/client.js';
import { Prisma, type Operation, type OperationAttendance, type PresenceAnswer, type SiteSyncStatus } from '../../generated/prisma/client.js';
import type { PresenceResult } from '../../site/client.js';

export const MAX_TITLE_LENGTH = 100;
export const MAX_DESCRIPTION_LENGTH = 1000;
/** Rappel envoyé une heure avant le début, aux personnes ayant répondu Présent ou Incertain. */
export const REMINDER_BEFORE_MS = 60 * 60 * 1000;
/** Taille maximale d'un menu de sélection Discord, et nombre de menus dans le message de validation. */
export const MENU_SIZE = 25;
export const MAX_MENUS = 4;

export interface Responses {
  readonly PRESENT: string[];
  readonly INCERTAIN: string[];
  readonly ABSENT: string[];
}

export type Draft = string[][];

/**
 * Répartit les personnes « Présent » dans les menus de validation (25 par menu, 4 menus au plus),
 * en gardant de la place pour ajouter des personnes venues sans s'inscrire.
 */
export function initialDraft(present: readonly string[]): Draft {
  const count = Math.min(MAX_MENUS, Math.max(1, Math.ceil((present.length + 5) / MENU_SIZE)));
  const draft: Draft = Array.from({ length: count }, () => []);
  present.slice(0, count * MENU_SIZE).forEach((id, i) => draft[Math.floor(i / MENU_SIZE)]!.push(id));
  return draft;
}

function readDraft(value: Prisma.JsonValue | null): Draft | null {
  if (!Array.isArray(value)) return null;
  return value.map((menu) => (Array.isArray(menu) ? menu.filter((id): id is string => typeof id === 'string') : []));
}

const SITE_STATUS: Record<Exclude<PresenceResult['kind'], 'a_reessayer'>, SiteSyncStatus> = {
  enregistree: 'ENVOYEE',
  aucun_compte: 'AUCUN_COMPTE',
  incertain: 'A_VERIFIER',
};

/**
 * Opérations : annonce, réponses (intention de venir), présences validées par le staff, suivi de l'envoi au site.
 * Les permissions (qui peut publier, valider, répondre) sont vérifiées par l'appelant, à chaque action.
 * Les transitions d'état sont atomiques : un double clic ou deux membres du staff en même temps ne produisent
 * jamais deux publications, deux rappels ni deux présences.
 */
export class OperationService {
  constructor(private readonly db: Db) {}

  async createDraft(input: { title: string; description: string; startsAt: Date; createdByDiscordId: string }): Promise<Operation | null> {
    const title = input.title.trim().slice(0, MAX_TITLE_LENGTH);
    const description = input.description.trim().slice(0, MAX_DESCRIPTION_LENGTH);
    if (title === '') return null;
    return this.db.operation.create({
      data: { title, description: description || null, startsAt: input.startsAt, createdByDiscordId: input.createdByDiscordId },
    });
  }

  get(id: string): Promise<Operation | null> {
    return this.db.operation.findUnique({ where: { id } });
  }

  /** Passe le brouillon à « ouverte ». Faux si déjà publié, annulé ou si l'heure est passée. */
  async publish(id: string, byDiscordId: string, now: Date): Promise<boolean> {
    const { count } = await this.db.operation.updateMany({
      where: { id, status: 'BROUILLON', startsAt: { gt: now } },
      data: { status: 'OUVERTE' },
    });
    if (count === 1) await this.audit('STAFF', byDiscordId, 'operation_publiee', { operationId: id });
    return count === 1;
  }

  /** Annule la publication si l'envoi du message Discord a échoué. */
  async unpublish(id: string): Promise<void> {
    await this.db.operation.updateMany({ where: { id, status: 'OUVERTE', announceMessageId: null }, data: { status: 'BROUILLON' } });
  }

  async setMessages(id: string, ids: { announceMessageId?: string; staffMessageId?: string }): Promise<void> {
    await this.db.operation.update({ where: { id }, data: ids });
  }

  /** Abandon d'un brouillon jamais publié : il est simplement marqué annulé (rien n'est supprimé). */
  async discardDraft(id: string): Promise<boolean> {
    const { count } = await this.db.operation.updateMany({ where: { id, status: 'BROUILLON' }, data: { status: 'ANNULEE', cancelledAt: new Date() } });
    return count === 1;
  }

  /** Réponse d'un membre. Modifiable jusqu'à l'heure de début. */
  async respond(id: string, discordId: string, answer: PresenceAnswer, now: Date): Promise<'ok' | 'fermee' | 'introuvable'> {
    const op = await this.get(id);
    if (!op) return 'introuvable';
    if (op.status !== 'OUVERTE' || op.startsAt.getTime() <= now.getTime()) return 'fermee';
    await this.db.operationResponse.upsert({
      where: { operationId_discordId: { operationId: id, discordId } },
      create: { operationId: id, discordId, answer },
      update: { answer },
    });
    return 'ok';
  }

  async responses(id: string): Promise<Responses> {
    const rows = await this.db.operationResponse.findMany({ where: { operationId: id }, orderBy: { createdAt: 'asc' } });
    const out: Responses = { PRESENT: [], INCERTAIN: [], ABSENT: [] };
    for (const r of rows) out[r.answer].push(r.discordId);
    return out;
  }

  /** Nouvelle date (opération encore ouverte). Le rappel sera renvoyé pour la nouvelle date. */
  async reschedule(id: string, startsAt: Date, byDiscordId: string, now: Date): Promise<Operation | null> {
    const before = await this.get(id);
    if (!before || before.status !== 'OUVERTE' || startsAt.getTime() <= now.getTime()) return null;
    const { count } = await this.db.operation.updateMany({ where: { id, status: 'OUVERTE' }, data: { startsAt, reminderSentAt: null } });
    if (count !== 1) return null;
    await this.audit('STAFF', byDiscordId, 'operation_reportee', { operationId: id, avant: before.startsAt.toISOString(), apres: startsAt.toISOString() });
    return this.get(id);
  }

  /** Annulation (opération encore ouverte). Les réponses sont conservées. */
  async cancel(id: string, byDiscordId: string): Promise<Operation | null> {
    const { count } = await this.db.operation.updateMany({ where: { id, status: 'OUVERTE' }, data: { status: 'ANNULEE', cancelledAt: new Date() } });
    if (count !== 1) return null;
    await this.audit('STAFF', byDiscordId, 'operation_annulee', { operationId: id });
    return this.get(id);
  }

  /** Opérations dont le rappel est dû (moins d'une heure avant le début, pas encore commencées). */
  findReminderDue(now: Date): Promise<Operation[]> {
    return this.db.operation.findMany({
      where: { status: 'OUVERTE', reminderSentAt: null, startsAt: { gt: now, lte: new Date(now.getTime() + REMINDER_BEFORE_MS) } },
    });
  }

  /** Réserve l'envoi du rappel (une seule fois, même si deux traitements se croisent). */
  async claimReminder(id: string, now: Date): Promise<boolean> {
    const { count } = await this.db.operation.updateMany({ where: { id, status: 'OUVERTE', reminderSentAt: null }, data: { reminderSentAt: now } });
    return count === 1;
  }

  findToClose(now: Date): Promise<Operation[]> {
    return this.db.operation.findMany({ where: { status: 'OUVERTE', startsAt: { lte: now } } });
  }

  /** Clôt les réponses à l'heure de début et prépare la sélection de validation à partir des « Présent ». */
  async close(id: string, now: Date): Promise<boolean> {
    const present = (await this.responses(id)).PRESENT;
    const { count } = await this.db.operation.updateMany({
      where: { id, status: 'OUVERTE', startsAt: { lte: now } },
      data: { status: 'TERMINEE', closedAt: now, validationDraft: initialDraft(present) },
    });
    if (count === 1) await this.audit('SYSTEME', null, 'operation_close', { operationId: id, presents_annonces: present.length });
    return count === 1;
  }

  async draft(id: string): Promise<Draft> {
    const op = await this.get(id);
    return (op && readDraft(op.validationDraft)) ?? [[]];
  }

  /** Mémorise la sélection d'un menu du message de validation. */
  async setDraftMenu(id: string, index: number, discordIds: readonly string[]): Promise<boolean> {
    if (!Number.isInteger(index) || index < 0 || index >= MAX_MENUS) return false;
    return this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ validationDraft: Prisma.JsonValue }[]>`
        SELECT "validationDraft" FROM "Operation" WHERE id = ${id} AND status = 'TERMINEE' FOR UPDATE`;
      const row = rows[0];
      if (!row) return false;
      const draft = readDraft(row.validationDraft) ?? [[]];
      if (index >= draft.length) return false;
      draft[index] = [...new Set(discordIds)].slice(0, MENU_SIZE);
      await tx.operation.update({ where: { id }, data: { validationDraft: draft } });
      return true;
    });
  }

  /**
   * Valide les présences sélectionnées. Ajoute uniquement les nouvelles personnes : une présence déjà validée
   * n'est jamais recréée ni retirée (elle a peut-être déjà été envoyée au site).
   */
  async validate(id: string, byDiscordId: string): Promise<{ added: string[]; kept: string[]; notRemoved: string[] } | null> {
    const op = await this.get(id);
    if (!op || op.status !== 'TERMINEE') return null;
    const selected = [...new Set((readDraft(op.validationDraft) ?? []).flat())];
    const existing = new Set((await this.db.operationAttendance.findMany({ where: { operationId: id }, select: { discordId: true } })).map((a) => a.discordId));
    const toAdd = selected.filter((d) => !existing.has(d));
    await this.db.operationAttendance.createMany({
      data: toAdd.map((discordId) => ({ operationId: id, discordId, validatedByDiscordId: byDiscordId })),
      skipDuplicates: true,
    });
    const after = await this.db.operationAttendance.findMany({ where: { operationId: id }, select: { discordId: true, validatedByDiscordId: true, validatedAt: true } });
    const added = toAdd.filter((d) => after.some((a) => a.discordId === d && a.validatedByDiscordId === byDiscordId));
    if (added.length > 0) await this.audit('STAFF', byDiscordId, 'presences_validees', { operationId: id, ajoutees: added });
    const selectedSet = new Set(selected);
    return {
      added,
      kept: [...existing].filter((d) => selectedSet.has(d)),
      notRemoved: [...existing].filter((d) => !selectedSet.has(d)),
    };
  }

  attendances(id: string): Promise<OperationAttendance[]> {
    return this.db.operationAttendance.findMany({ where: { operationId: id }, orderBy: { validatedAt: 'asc' } });
  }

  /** Présences à envoyer au site (les plus anciennes d'abord). */
  pendingSite(limit: number): Promise<OperationAttendance[]> {
    return this.db.operationAttendance.findMany({ where: { siteStatus: 'EN_ATTENTE' }, orderBy: { validatedAt: 'asc' }, take: limit });
  }

  /**
   * Réserve une présence pour l'envoi : elle passe « à vérifier » AVANT l'appel au site. Si Galoob s'arrête
   * pendant l'appel, elle ne sera donc jamais renvoyée automatiquement (pas de double comptage).
   */
  async claimForSending(attendanceId: string): Promise<boolean> {
    const { count } = await this.db.operationAttendance.updateMany({
      where: { id: attendanceId, siteStatus: 'EN_ATTENTE' },
      data: { siteStatus: 'A_VERIFIER', siteAttempts: { increment: 1 }, siteLastError: 'envoi en cours' },
    });
    return count === 1;
  }

  async recordSiteResult(attendanceId: string, result: PresenceResult, now: Date): Promise<SiteSyncStatus> {
    if (result.kind === 'a_reessayer') {
      await this.db.operationAttendance.update({ where: { id: attendanceId }, data: { siteStatus: 'EN_ATTENTE', siteLastError: result.error } });
      return 'EN_ATTENTE';
    }
    const status = SITE_STATUS[result.kind];
    await this.db.operationAttendance.update({
      where: { id: attendanceId },
      data: {
        siteStatus: status,
        siteLastError: result.kind === 'incertain' ? result.error : null,
        ...(status === 'ENVOYEE' ? { siteSentAt: now } : {}),
      },
    });
    const att = await this.db.operationAttendance.findUnique({ where: { id: attendanceId } });
    await this.audit('SYSTEME', null, 'presence_site', { attendanceId, operationId: att?.operationId, resultat: status }, att?.discordId ?? null);
    return status;
  }

  /**
   * Remet en file d'envoi les présences d'une opération ayant un statut donné, sur décision du staff :
   * « aucun compte » (la personne a lié son compte depuis) ou « à vérifier » (le staff a constaté sur le site
   * que la présence n'avait pas été enregistrée).
   */
  async requeue(operationId: string, from: 'AUCUN_COMPTE' | 'A_VERIFIER', byDiscordId: string): Promise<number> {
    const { count } = await this.db.operationAttendance.updateMany({
      where: { operationId, siteStatus: from },
      data: { siteStatus: 'EN_ATTENTE', siteLastError: null },
    });
    if (count > 0) await this.audit('STAFF', byDiscordId, 'presences_renvoyees', { operationId, depuis: from, nombre: count });
    return count;
  }

  private async audit(actorType: 'SYSTEME' | 'STAFF', actorDiscordId: string | null, action: string, details: Prisma.InputJsonObject, targetDiscordId: string | null = null): Promise<void> {
    await this.db.auditLog.create({ data: { actorType, actorDiscordId, action, targetDiscordId, details } });
  }
}
