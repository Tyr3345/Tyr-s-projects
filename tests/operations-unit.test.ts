import { describe, expect, it } from 'vitest';
import { attendanceList, mentionList } from '../src/bot/operations.js';
import type { OperationAttendance } from '../src/generated/prisma/client.js';
import { localToInstant, parseOperationDate } from '../src/modules/operations/dates.js';
import { initialDraft } from '../src/modules/operations/service.js';
import { SiteClient, type FetchLike } from '../src/site/client.js';
import { readBotEnv } from '../src/config/env.js';
import { channelOverwrites } from '../src/discord/setup/plan.js';
import { TARGET_CATEGORIES } from '../src/discord/structure/target.js';

const NOW = new Date('2026-12-21T10:00:00Z');
const ID = '123456789012345678';

describe('dates des opérations (heure de Paris)', () => {
  it('comprend les formats usuels, en heure d\'hiver et d\'été', () => {
    expect(parseOperationDate('24/12/2026 21:00', NOW)).toEqual({ ok: true, date: new Date('2026-12-24T20:00:00Z') });
    expect(parseOperationDate('24/12/2026 21h00', NOW)).toEqual({ ok: true, date: new Date('2026-12-24T20:00:00Z') });
    expect(parseOperationDate(' 24/12/2026 21h ', NOW)).toEqual({ ok: true, date: new Date('2026-12-24T20:00:00Z') });
    expect(parseOperationDate('1/7/2027 20:30', NOW)).toEqual({ ok: true, date: new Date('2027-07-01T18:30:00Z') });
  });

  it('sans année : la prochaine date à venir', () => {
    expect(parseOperationDate('24/12 21:00', NOW)).toEqual({ ok: true, date: new Date('2026-12-24T20:00:00Z') });
    expect(parseOperationDate('05/01 21:00', NOW)).toEqual({ ok: true, date: new Date('2027-01-05T20:00:00Z') });
  });

  it('refuse les dates mal écrites, impossibles ou passées', () => {
    expect(parseOperationDate('demain soir', NOW)).toEqual({ ok: false, reason: 'format' });
    expect(parseOperationDate('31/02/2027 21:00', NOW)).toEqual({ ok: false, reason: 'invalide' });
    expect(parseOperationDate('24/12/2026 25:00', NOW)).toEqual({ ok: false, reason: 'invalide' });
    expect(parseOperationDate('20/12/2026 21:00', NOW)).toEqual({ ok: false, reason: 'passee' });
    // 02:30 n'existe pas le jour du passage à l'heure d'été.
    expect(localToInstant(2027, 3, 28, 2, 30)).toBeNull();
  });
});

describe('répartition dans les menus de validation', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `${100000000000000000n + BigInt(i)}`);
  it('garde de la place pour ajouter des personnes', () => {
    expect(initialDraft([])).toEqual([[]]);
    expect(initialDraft(ids(20)).map((m) => m.length)).toEqual([20]);
    expect(initialDraft(ids(25)).map((m) => m.length)).toEqual([25, 0]);
    expect(initialDraft(ids(60)).map((m) => m.length)).toEqual([25, 25, 10]);
    expect(initialDraft(ids(120)).map((m) => m.length)).toEqual([25, 25, 25, 25]);
  });
});

describe('listes affichées', () => {
  it('tronque proprement au-delà de la limite Discord', () => {
    expect(mentionList([])).toBe('—');
    const many = Array.from({ length: 80 }, () => ID);
    const text = mentionList(many);
    expect(text.length).toBeLessThanOrEqual(1024);
    expect(text).toMatch(/… et \d+ autre\(s\)$/);
  });

  it('affiche l\'état d\'envoi au site de chaque présence', () => {
    const att = { discordId: ID, siteStatus: 'AUCUN_COMPTE' } as OperationAttendance;
    expect(attendanceList([att])).toBe(`<@${ID}> — ⚠️ aucun compte du site lié`);
  });
});

describe('client du site', () => {
  const config = { baseUrl: 'https://site.example', header: 'Authorization', token: 'cle-secrete' };
  const respond = (status: number): FetchLike => async () => ({ status });
  const fail = (error: Error): FetchLike => async () => {
    throw error;
  };
  const withCause = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: { code } });

  it('appelle la route confirmée avec la clé dans l\'en-tête', async () => {
    const calls: { url: string; headers: Record<string, string>; method: string }[] = [];
    const client = new SiteClient(config, async (url, init) => {
      calls.push({ url, headers: init.headers, method: init.method });
      return { status: 204 };
    });
    expect(await client.recordPresence(ID)).toEqual({ kind: 'enregistree' });
    expect(calls).toEqual([{ url: `https://site.example/api/bot-discord/voter/${ID}`, method: 'POST', headers: { Authorization: 'Bearer cle-secrete' } }]);

    const custom = new SiteClient({ ...config, header: 'X-Api-Key' }, async (_url, init) => {
      calls.push({ url: '', headers: init.headers, method: init.method });
      return { status: 204 };
    });
    await custom.recordPresence(ID);
    expect(calls[1]?.headers).toEqual({ 'X-Api-Key': 'cle-secrete' });
  });

  it('interprète les réponses sans jamais risquer un double comptage', async () => {
    expect(await new SiteClient(config, respond(404)).recordPresence(ID)).toEqual({ kind: 'aucun_compte' });
    expect((await new SiteClient(config, respond(401)).recordPresence(ID)).kind).toBe('a_reessayer');
    expect((await new SiteClient(config, respond(429)).recordPresence(ID)).kind).toBe('a_reessayer');
    expect((await new SiteClient(config, respond(500)).recordPresence(ID)).kind).toBe('incertain');
    expect((await new SiteClient(config, fail(withCause('ECONNREFUSED'))).recordPresence(ID)).kind).toBe('a_reessayer');
    expect((await new SiteClient(config, fail(withCause('ENOTFOUND'))).recordPresence(ID)).kind).toBe('a_reessayer');
    expect((await new SiteClient(config, fail(withCause('ECONNRESET'))).recordPresence(ID)).kind).toBe('incertain');
    expect((await new SiteClient(config, fail(new DOMException('délai', 'TimeoutError'))).recordPresence(ID)).kind).toBe('incertain');
  });

  it('n\'écrit jamais la clé dans les erreurs', async () => {
    for (const f of [respond(401), respond(500), fail(withCause('ECONNREFUSED'))]) {
      const r = await new SiteClient(config, f).recordPresence(ID);
      expect(JSON.stringify(r)).not.toContain('cle-secrete');
    }
  });

  it('refuse un identifiant Discord invalide sans appeler le site', async () => {
    let called = false;
    const r = await new SiteClient(config, async () => {
      called = true;
      return { status: 204 };
    }).recordPresence('../admin');
    expect(r.kind).toBe('a_reessayer');
    expect(called).toBe(false);
  });
});

describe('configuration de la liaison avec le site', () => {
  const base = { DISCORD_TOKEN: 't', DISCORD_GUILD_ID: ID, DATABASE_URL: 'postgresql://x' };
  it('facultative tant qu\'elle n\'est pas remplie', () => {
    expect(readBotEnv(base).siteApi).toBeNull();
  });
  it('lue et nettoyée quand elle est remplie', () => {
    expect(readBotEnv({ ...base, SITE_API_URL: 'https://site.example/', SITE_API_TOKEN: 'k' }).siteApi).toEqual({
      baseUrl: 'https://site.example',
      header: 'Authorization',
      token: 'k',
    });
  });
  it('refuse une adresse non sécurisée ou une moitié de configuration, sans afficher la clé', () => {
    expect(() => readBotEnv({ ...base, SITE_API_URL: 'http://site.example', SITE_API_TOKEN: 'secret-k' })).toThrow(/https/);
    expect(() => readBotEnv({ ...base, SITE_API_TOKEN: 'secret-k' })).toThrow(/tous les deux/);
    try {
      readBotEnv({ ...base, SITE_API_URL: 'ftp://x', SITE_API_TOKEN: 'secret-k' });
    } catch (e) {
      expect(String(e)).not.toContain('secret-k');
    }
  });
});

describe('salon #opérations', () => {
  const channel = TARGET_CATEGORIES.flatMap((c) => c.channels).find((c) => c.name === 'opérations')!;
  it('est prévu, lisible par les candidats et membres, sans droit d\'écrire (seul Galoob écrit)', () => {
    expect(channel).toBeDefined();
    const overwrites = channelOverwrites(channel);
    const send = 1n << 11n; // SendMessages
    for (const o of overwrites.filter((o) => o.target !== 'bot' && o.target !== 'everyone')) {
      expect(o.allow & send).toBe(0n);
    }
    expect(overwrites.find((o) => o.target === 'bot')!.allow & send).toBe(send);
    expect(overwrites.some((o) => o.target === 'visiteur')).toBe(false);
  });
});
