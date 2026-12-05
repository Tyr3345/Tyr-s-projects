/**
 * Tests d'intégration des services, sur une vraie base PostgreSQL.
 * Lancés seulement si TEST_DATABASE_URL est défini (base dédiée aux tests : elle est vidée à chaque test).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, type Db } from '../src/db/client.js';
import { DepartureService } from '../src/modules/departures/service.js';
import { OnboardingService } from '../src/modules/onboarding/service.js';

const url = process.env.TEST_DATABASE_URL;
const ID = '123456789012345678';
const T0 = new Date('2026-01-10T20:00:00Z');

describe.skipIf(!url)('services Galoob (base réelle)', () => {
  let db: Db;
  let onboarding: OnboardingService;
  let departures: DepartureService;

  beforeAll(() => {
    db = createDb(url!);
    onboarding = new OnboardingService(db);
    departures = new DepartureService(db);
  });
  afterAll(async () => db.$disconnect());
  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE "AuditLog", "Departure", "RulesAcceptance", "Member", "BotSetting" CASCADE');
  });

  const arrive = () => onboarding.registerArrival({ discordId: ID, username: 'tyr', joinedAt: T0 });

  it('enregistre une arrivée et la journalise', async () => {
    const { member, returning } = await arrive();
    expect(returning).toBe(false);
    expect(member).toMatchObject({ status: 'NOUVEAU', step: 'CHOIX', inGuild: true });
    expect(await db.auditLog.count({ where: { action: 'arrivee', targetDiscordId: ID } })).toBe(1);
  });

  it('« Non » : visiteur', async () => {
    await arrive();
    expect(await onboarding.chooseVisitor(ID)).toEqual({ status: 'VISITEUR', changed: true });
    expect(await onboarding.chooseVisitor(ID)).toEqual({ status: 'VISITEUR', changed: false });
  });

  it('« Oui » : candidat, étape règlement ; un visiteur peut devenir joueur plus tard', async () => {
    await arrive();
    await onboarding.chooseVisitor(ID);
    expect(await onboarding.choosePlayer(ID, '1')).toEqual({ status: 'CANDIDAT', step: 'REGLEMENT' });
    // Un candidat ne redevient pas visiteur par erreur.
    expect((await onboarding.chooseVisitor(ID)).status).toBe('CANDIDAT');
  });

  it('le règlement exige une acceptation explicite, une seule fois, et fait avancer le parcours', async () => {
    await arrive();
    expect(await onboarding.acceptRules(ID, '1')).toBe('pas_candidat');
    await onboarding.choosePlayer(ID, '1');
    const [a, b] = await Promise.all([onboarding.acceptRules(ID, '1'), onboarding.acceptRules(ID, '1')]);
    expect([a, b].sort()).toEqual(['acceptee', 'deja_acceptee']);
    expect(await db.rulesAcceptance.count()).toBe(1);
    expect((await onboarding.getMember(ID))?.step).toBe('PRESENTATION');
  });

  it('reprend un parcours interrompu sans perdre l\'acceptation', async () => {
    await arrive();
    await onboarding.choosePlayer(ID, '1');
    await onboarding.acceptRules(ID, '1');
    expect(await onboarding.choosePlayer(ID, '1')).toEqual({ status: 'CANDIDAT', step: 'PRESENTATION' });
  });

  it('une nouvelle version du règlement doit être acceptée à nouveau', async () => {
    await arrive();
    await onboarding.choosePlayer(ID, '1');
    await onboarding.acceptRules(ID, '1');
    // Départ puis retour : le parcours reprend au choix, l'historique est conservé.
    await departures.registerDeparture({ discordId: ID, username: 'tyr', roles: ['Candidat'], leftAt: new Date() });
    const back = await onboarding.registerArrival({ discordId: ID, username: 'tyr', joinedAt: new Date() });
    expect(back.returning).toBe(true);
    expect(await onboarding.choosePlayer(ID, '2')).toEqual({ status: 'CANDIDAT', step: 'REGLEMENT' });
    expect(await onboarding.acceptRules(ID, '2')).toBe('acceptee');
    expect(await db.rulesAcceptance.count()).toBe(2);
  });

  it('un membre validé n\'est pas renvoyé dans le parcours', async () => {
    await onboarding.importExisting({ discordId: ID, username: 'tyr', joinedAt: T0, status: 'MEMBRE' });
    expect((await onboarding.choosePlayer(ID, '1')).status).toBe('MEMBRE');
    expect((await onboarding.chooseVisitor(ID)).status).toBe('MEMBRE');
    expect(await onboarding.importExisting({ discordId: ID, username: 'tyr', joinedAt: T0, status: 'NOUVEAU' })).toBe(false);
  });

  it('un départ est enregistré sans rien supprimer', async () => {
    await arrive();
    await onboarding.choosePlayer(ID, '1');
    await onboarding.acceptRules(ID, '1');
    const { departure, joinedAt } = await departures.registerDeparture({
      discordId: ID, username: 'tyr', roles: ['Candidat'], leftAt: new Date('2026-03-01T10:00:00Z'),
    });
    expect(joinedAt).toEqual(T0);
    expect(departure.roles).toEqual(['Candidat']);
    const member = await onboarding.getMember(ID);
    expect(member).toMatchObject({ inGuild: false, username: 'tyr' });
    expect(await db.rulesAcceptance.count()).toBe(1);
  });

  it('le motif de départ est historisé avec son auteur', async () => {
    await arrive();
    const { departure } = await departures.registerDeparture({ discordId: ID, username: 'tyr', roles: [], leftAt: new Date() });
    const STAFF = '987654321098765432';
    expect(await departures.setReason(departure.id, '   ', STAFF)).toBeNull();
    await departures.setReason(departure.id, 'Inactif depuis 3 mois', STAFF);
    await departures.setReason(departure.id, 'A rejoint une autre communauté', STAFF);
    const stored = await db.departure.findUniqueOrThrow({ where: { id: departure.id } });
    expect(stored).toMatchObject({ reason: 'A rejoint une autre communauté', reasonByDiscordId: STAFF });
    const logs = await db.auditLog.findMany({ where: { actorDiscordId: STAFF }, orderBy: { createdAt: 'asc' } });
    expect(logs.map((l) => l.action)).toEqual(['depart_motif_ajoute', 'depart_motif_modifie']);
  });

  it('détecte au démarrage les départs survenus pendant une panne', async () => {
    await arrive();
    await onboarding.registerArrival({ discordId: '223456789012345678', username: 'ami', joinedAt: T0 });
    const missing = await departures.findMissing(new Set([ID]));
    expect(missing).toEqual([{ discordId: '223456789012345678', username: 'ami' }]);
  });
});
