/**
 * Opérations, sur une vraie base PostgreSQL (lancé seulement si TEST_DATABASE_URL est défini).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, type Db } from '../src/db/client.js';
import { OperationService } from '../src/modules/operations/service.js';

const url = process.env.TEST_DATABASE_URL;
const STAFF = '100000000000000001';
const A = '200000000000000001';
const B = '200000000000000002';
const C = '200000000000000003';
const NOW = new Date('2026-12-21T10:00:00Z');
const START = new Date('2026-12-24T20:00:00Z');
const AFTER = new Date('2026-12-24T20:05:00Z');

describe.skipIf(!url)('opérations (base réelle)', () => {
  let db: Db;
  let ops: OperationService;

  beforeAll(() => {
    db = createDb(url!);
    ops = new OperationService(db);
  });
  afterAll(async () => db.$disconnect());
  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE "OperationAttendance", "OperationResponse", "Operation", "AuditLog" CASCADE');
  });

  const published = async () => {
    const op = (await ops.createDraft({ title: '  Patrouille  ', description: '', startsAt: START, createdByDiscordId: STAFF }))!;
    expect(await ops.publish(op.id, STAFF, NOW)).toBe(true);
    return op;
  };

  it('brouillon : titre obligatoire, publication une seule fois même en cas de double clic', async () => {
    expect(await ops.createDraft({ title: '   ', description: '', startsAt: START, createdByDiscordId: STAFF })).toBeNull();
    const op = (await ops.createDraft({ title: ' Patrouille ', description: ' ', startsAt: START, createdByDiscordId: STAFF }))!;
    expect(op).toMatchObject({ title: 'Patrouille', description: null, status: 'BROUILLON', universe: 'HALO' });
    const results = await Promise.all([ops.publish(op.id, STAFF, NOW), ops.publish(op.id, STAFF, NOW)]);
    expect(results.sort()).toEqual([false, true]);
    expect(await db.auditLog.count({ where: { action: 'operation_publiee' } })).toBe(1);
  });

  it('réponses : modifiables jusqu\'au début, puis closes', async () => {
    const op = await published();
    expect(await ops.respond(op.id, A, 'PRESENT', NOW)).toBe('ok');
    expect(await ops.respond(op.id, B, 'INCERTAIN', NOW)).toBe('ok');
    expect(await ops.respond(op.id, A, 'ABSENT', NOW)).toBe('ok');
    expect(await ops.respond(op.id, A, 'PRESENT', NOW)).toBe('ok');
    expect(await ops.responses(op.id)).toEqual({ PRESENT: [A], INCERTAIN: [B], ABSENT: [] });
    expect(await ops.respond(op.id, C, 'PRESENT', AFTER)).toBe('fermee');
    expect(await ops.respond('inconnue', C, 'PRESENT', NOW)).toBe('introuvable');
  });

  it('rappel une heure avant, une seule fois ; de nouveau après un report', async () => {
    const op = await published();
    expect(await ops.findReminderDue(NOW)).toHaveLength(0);
    const H = new Date(START.getTime() - 30 * 60 * 1000);
    expect((await ops.findReminderDue(H)).map((o) => o.id)).toEqual([op.id]);
    expect(await Promise.all([ops.claimReminder(op.id, H), ops.claimReminder(op.id, H)])).toContain(false);
    expect(await ops.findReminderDue(H)).toHaveLength(0);

    const later = new Date('2026-12-26T20:00:00Z');
    expect(await ops.reschedule(op.id, later, STAFF, AFTER)).not.toBeNull();
    expect((await ops.get(op.id))?.reminderSentAt).toBeNull();
    expect(await ops.reschedule(op.id, NOW, STAFF, AFTER)).toBeNull(); // date passée
  });

  it('annulation : réponses conservées, plus de modification possible', async () => {
    const op = await published();
    await ops.respond(op.id, A, 'PRESENT', NOW);
    expect((await ops.cancel(op.id, STAFF))?.status).toBe('ANNULEE');
    expect(await ops.cancel(op.id, STAFF)).toBeNull();
    expect(await ops.respond(op.id, B, 'PRESENT', NOW)).toBe('fermee');
    expect((await ops.responses(op.id)).PRESENT).toEqual([A]);
  });

  it('clôture à l\'heure de début : les « Présent » sont présélectionnés pour la validation', async () => {
    const op = await published();
    await ops.respond(op.id, A, 'PRESENT', NOW);
    await ops.respond(op.id, B, 'ABSENT', NOW);
    expect(await ops.findToClose(NOW)).toHaveLength(0);
    expect((await ops.findToClose(AFTER)).map((o) => o.id)).toEqual([op.id]);
    expect(await Promise.all([ops.close(op.id, AFTER), ops.close(op.id, AFTER)])).toContain(false);
    expect(await ops.draft(op.id)).toEqual([[A]]);
  });

  it('validation : seules les présences sélectionnées, jamais deux fois, jamais retirées', async () => {
    const op = await published();
    await ops.respond(op.id, A, 'PRESENT', NOW);
    await ops.respond(op.id, B, 'PRESENT', NOW);
    expect(await ops.validate(op.id, STAFF)).toBeNull(); // pas encore close
    await ops.close(op.id, AFTER);

    // B n'est finalement pas venu ; C est venu sans s'inscrire.
    expect(await ops.setDraftMenu(op.id, 0, [A, C, C])).toBe(true);
    expect(await ops.setDraftMenu(op.id, 3, [B])).toBe(false); // menu inexistant
    const first = (await ops.validate(op.id, STAFF))!;
    expect(first.added.sort()).toEqual([A, C].sort());

    // Revalider ne crée rien en double ; retirer A ensuite ne supprime pas sa présence.
    await ops.setDraftMenu(op.id, 0, [C]);
    const second = (await ops.validate(op.id, STAFF))!;
    expect(second).toEqual({ added: [], kept: [C], notRemoved: [A] });
    expect((await ops.attendances(op.id)).map((a) => a.discordId).sort()).toEqual([A, C].sort());
  });

  it('envoi au site : réservé avant l\'appel, résultat enregistré, renvoi seulement sur décision du staff', async () => {
    const op = await published();
    await ops.respond(op.id, A, 'PRESENT', NOW);
    await ops.respond(op.id, B, 'PRESENT', NOW);
    await ops.close(op.id, AFTER);
    await ops.validate(op.id, STAFF);
    const [a, b] = await ops.attendances(op.id);

    expect(await ops.pendingSite(10)).toHaveLength(2);
    expect(await Promise.all([ops.claimForSending(a!.id), ops.claimForSending(a!.id)])).toContain(false);
    // Galoob s'arrête pendant l'appel : la présence reste « à vérifier », elle ne repart pas toute seule.
    expect((await ops.pendingSite(10)).map((x) => x.id)).toEqual([b!.id]);

    expect(await ops.recordSiteResult(a!.id, { kind: 'enregistree' }, AFTER)).toBe('ENVOYEE');
    await ops.claimForSending(b!.id);
    expect(await ops.recordSiteResult(b!.id, { kind: 'aucun_compte' }, AFTER)).toBe('AUCUN_COMPTE');
    expect(await ops.pendingSite(10)).toHaveLength(0);

    expect(await ops.requeue(op.id, 'AUCUN_COMPTE', STAFF)).toBe(1);
    await ops.claimForSending(b!.id);
    expect(await ops.recordSiteResult(b!.id, { kind: 'a_reessayer', error: 'site injoignable' }, AFTER)).toBe('EN_ATTENTE');
    expect((await ops.pendingSite(10)).map((x) => x.id)).toEqual([b!.id]);

    const sent = (await ops.attendances(op.id)).find((x) => x.id === a!.id)!;
    expect(sent).toMatchObject({ siteStatus: 'ENVOYEE', siteAttempts: 1, siteLastError: null });
    expect(sent.siteSentAt).toEqual(AFTER);
  });
});
