import { describe, expect, it } from 'vitest';
import { auditGuild } from '../src/discord/structure/compare.js';
import { ADMINISTRATOR, roleCanView, VIEW_CHANNEL } from '../src/discord/structure/permissions.js';
import { renderReport } from '../src/discord/structure/report.js';
import { normalizeName, TARGET_CATEGORIES, TARGET_ROLES, viewersOf } from '../src/discord/structure/target.js';
import type { ChannelSnapshot, GuildSnapshot, OverwriteSnapshot, RoleSnapshot } from '../src/discord/structure/types.js';
import { ConfigError, readDiscordAuditEnv } from '../src/config/env.js';

const GUILD_ID = '100000000000000000';
const SEND = 1n << 11n;

function role(id: string, name: string, position: number, permissions = 0n, managed = false): RoleSnapshot {
  return { id, name, position, permissions, managed };
}
function deny(id: string, bits: bigint): OverwriteSnapshot {
  return { id, type: 'role', allow: 0n, deny: bits };
}
function allow(id: string, bits: bigint): OverwriteSnapshot {
  return { id, type: 'role', allow: bits, deny: 0n };
}

const ROLE_IDS: Record<string, string> = Object.fromEntries(
  TARGET_ROLES.map((r, i) => [r.key, String(200000000000000000n + BigInt(i))]),
);
const BOT_ROLE_ID = '300000000000000000';

/** Construit un serveur conforme au plan, puis permet d'y injecter des écarts. */
function compliantGuild(): { roles: RoleSnapshot[]; channels: ChannelSnapshot[]; snapshot: () => GuildSnapshot } {
  const roles: RoleSnapshot[] = [role(GUILD_ID, '@everyone', 0, VIEW_CHANNEL | SEND)];
  const n = TARGET_ROLES.length;
  TARGET_ROLES.forEach((t, i) => {
    roles.push(role(ROLE_IDS[t.key]!, t.name, n - i + 1, t.key === 'fondateur' ? ADMINISTRATOR : 0n));
  });
  // Rôle géré du bot, juste sous Recruteur (même niveau que « Bots »).
  const botsPos = roles.find((r) => r.name === 'Bots')!.position;
  roles.push(role(BOT_ROLE_ID, 'Community Hub Bot', botsPos, 0n, true));

  const channels: ChannelSnapshot[] = [];
  let next = 400000000000000000n;
  for (const cat of TARGET_CATEGORIES) {
    const catId = String(next++);
    channels.push({
      id: catId,
      name: cat.name,
      kind: 'category',
      parentId: null,
      overwrites: cat.private ? [deny(GUILD_ID, VIEW_CHANNEL)] : [],
    });
    for (const ch of cat.channels) {
      const overwrites: OverwriteSnapshot[] = [];
      if (ch.private) {
        overwrites.push(deny(GUILD_ID, VIEW_CHANNEL));
        for (const v of viewersOf(ch)) overwrites.push(allow(ROLE_IDS[v]!, VIEW_CHANNEL));
      }
      channels.push({ id: String(next++), name: ch.name, kind: ch.kind, parentId: catId, overwrites });
    }
  }
  const settings = { verificationLevel: 2, mfaLevel: 1, explicitContentFilter: 2, defaultMessageNotifications: 1 };
  return {
    roles,
    channels,
    snapshot: () => ({ id: GUILD_ID, name: 'Test', everyoneRoleId: GUILD_ID, botRoleId: BOT_ROLE_ID, settings, roles, channels }),
  };
}

const codes = (g: GuildSnapshot): string[] => auditGuild(g).findings.map((f) => f.code);

describe('normalizeName', () => {
  it('ignore casse, accents, émojis et séparateurs décoratifs', () => {
    expect(normalizeName('📢・Annonces')).toBe('annonces');
    expect(normalizeName('Vocal Général')).toBe('vocal-general');
    expect(normalizeName('validation-arrivées')).toBe('validation-arrivees');
    expect(normalizeName('│ logs-rh │')).toBe('logs-rh');
  });
});

describe('roleCanView', () => {
  const g = compliantGuild().snapshot();
  const everyone = g.roles.find((r) => r.id === GUILD_ID)!;
  const membre = g.roles.find((r) => r.name === 'Membre')!;
  const recruteur = g.roles.find((r) => r.name === 'Recruteur')!;
  const departs = g.channels.find((c) => c.name === 'départs')!;

  it('respecte le refus sur @everyone et l\'autorisation du rôle', () => {
    expect(roleCanView(g, everyone, departs)).toBe(false);
    expect(roleCanView(g, membre, departs)).toBe(false);
    expect(roleCanView(g, recruteur, departs)).toBe(true);
  });

  it('considère que « Administrateur » voit tout, même un salon privé', () => {
    const admin = { ...membre, permissions: ADMINISTRATOR };
    expect(roleCanView(g, admin, departs)).toBe(true);
  });
});

describe('auditGuild', () => {
  it('ne signale rien de critique ni d\'attention sur un serveur conforme', () => {
    const result = auditGuild(compliantGuild().snapshot());
    expect(result.findings.filter((f) => f.severity !== 'info')).toEqual([]);
    expect(result.rolesMissing).toEqual([]);
    expect(result.channelsMissing).toEqual([]);
    expect(result.channelsOutsidePlan).toEqual([]);
  });

  it('signale un salon RH visible par @everyone', () => {
    const g = compliantGuild();
    const idx = g.channels.findIndex((c) => c.name === 'dossiers-membres');
    g.channels[idx] = { ...g.channels[idx]!, overwrites: [] };
    expect(codes(g.snapshot())).toContain('private.everyone');
  });

  it('signale un salon RH ouvert à un rôle non autorisé', () => {
    const g = compliantGuild();
    const idx = g.channels.findIndex((c) => c.name === 'départs');
    const ch = g.channels[idx]!;
    g.channels[idx] = { ...ch, overwrites: [...ch.overwrites, allow(ROLE_IDS.candidat!, VIEW_CHANNEL)] };
    const findings = auditGuild(g.snapshot()).findings;
    expect(findings).toContainEqual(expect.objectContaining({ code: 'private.exposed', severity: 'critique' }));
    expect(findings.find((f) => f.code === 'private.exposed')?.message).toContain('Candidat');
  });

  it('signale un Modérateur qui voit #départs (réservé RH)', () => {
    const g = compliantGuild();
    const idx = g.channels.findIndex((c) => c.name === 'départs');
    const ch = g.channels[idx]!;
    g.channels[idx] = { ...ch, overwrites: [...ch.overwrites, allow(ROLE_IDS.moderateur!, VIEW_CHANNEL)] };
    expect(codes(g.snapshot())).toContain('private.exposed');
  });

  it('signale la permission Administrateur ailleurs que sur Fondateur', () => {
    const g = compliantGuild();
    const idx = g.roles.findIndex((r) => r.name === 'Administrateur');
    g.roles[idx] = { ...g.roles[idx]!, permissions: ADMINISTRATOR };
    expect(codes(g.snapshot())).toContain('role.admin');
  });

  it('signale un bot Administrateur et un bot placé au-dessus du staff', () => {
    const g = compliantGuild();
    const idx = g.roles.findIndex((r) => r.id === BOT_ROLE_ID);
    g.roles[idx] = { ...g.roles[idx]!, permissions: ADMINISTRATOR, position: 999 };
    const c = codes(g.snapshot());
    expect(c).toContain('role.admin.bot');
    expect(c).toContain('bot.above_staff');
  });

  it('liste les manques et conserve l\'existant hors plan', () => {
    const g = compliantGuild();
    const without = g.channels.filter((c) => c.name !== 'tickets');
    without.push({ id: '999999999999999999', name: 'vieux-salon', kind: 'text', parentId: null, overwrites: [] });
    const roles = g.roles.filter((r) => r.name !== 'Quarantaine');
    const result = auditGuild({ ...g.snapshot(), channels: without, roles });
    expect(result.channelsMissing).toContain('#tickets (ASSISTANCE)');
    expect(result.rolesMissing).toContain('Quarantaine (proposé)');
    expect(result.channelsOutsidePlan).toEqual(['#vieux-salon']);
  });

  it('reconnaît les noms décorés et signale les réglages de sécurité faibles', () => {
    const g = compliantGuild();
    const idx = g.channels.findIndex((c) => c.name === 'annonces');
    g.channels[idx] = { ...g.channels[idx]!, name: '📢・Annonces' };
    const snap = { ...g.snapshot(), settings: { verificationLevel: 0, mfaLevel: 0, explicitContentFilter: 0, defaultMessageNotifications: 0 } };
    const result = auditGuild(snap);
    expect(result.channelsMissing).not.toContain('#annonces (INFORMATIONS)');
    expect(result.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining(['settings.verification', 'settings.mfa', 'settings.explicit', 'settings.notifications']),
    );
  });

  it('trie les constats du plus grave au moins grave', () => {
    const g = compliantGuild();
    const idx = g.channels.findIndex((c) => c.name === 'logs-rh');
    g.channels[idx] = { ...g.channels[idx]!, overwrites: [] };
    const snap = { ...g.snapshot(), settings: { verificationLevel: 0, mfaLevel: 1, explicitContentFilter: 0, defaultMessageNotifications: 1 } };
    const sev = auditGuild(snap).findings.map((f) => f.severity);
    expect(sev).toEqual([...sev].sort((a, b) => ['critique', 'attention', 'info'].indexOf(a) - ['critique', 'attention', 'info'].indexOf(b)));
    expect(sev[0]).toBe('critique');
  });
});

describe('renderReport', () => {
  it('produit un rapport lisible qui échappe le Markdown des noms', () => {
    const g = compliantGuild();
    const md = renderReport(auditGuild({ ...g.snapshot(), name: 'Serveur *test*' }), new Date('2026-12-04T00:00:00Z'));
    expect(md).toContain('# Audit Discord — Serveur \\*test\\*');
    expect(md).toContain('lecture seule');
  });
});

describe('readDiscordAuditEnv', () => {
  it('accepte une configuration valide', () => {
    expect(readDiscordAuditEnv({ DISCORD_TOKEN: 'abc', DISCORD_GUILD_ID: '123456789012345678' })).toEqual({
      token: 'abc',
      guildId: '123456789012345678',
    });
  });

  it('tolère le caractère invisible ajouté par le Bloc-notes de Windows', () => {
    expect(readDiscordAuditEnv({ '\uFEFFDISCORD_TOKEN': 'abc', DISCORD_GUILD_ID: '123456789012345678' }).token).toBe('abc');
  });

  it('refuse une configuration invalide sans divulguer le token', () => {
    const run = () => readDiscordAuditEnv({ DISCORD_TOKEN: 'secret-token-value', DISCORD_GUILD_ID: 'abc' });
    expect(run).toThrow(ConfigError);
    expect(run).toThrow(/DISCORD_GUILD_ID/);
    try {
      run();
    } catch (e) {
      expect((e as Error).message).not.toContain('secret-token-value');
    }
  });
});
