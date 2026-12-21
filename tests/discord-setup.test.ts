import { PermissionFlagsBits as P } from 'discord.js';
import { describe, expect, it } from 'vitest';
import { auditGuild } from '../src/discord/structure/compare.js';
import {
  buildSetupPlan,
  categoryOverwrites,
  channelOverwrites,
  fullSetupPermissions,
  inviteUrl,
  type SetupAction,
} from '../src/discord/setup/plan.js';
import { renderPlan } from '../src/discord/setup/render.js';
import { TARGET_CATEGORIES, TARGET_ROLES, type TargetChannel } from '../src/discord/structure/target.js';
import type { ChannelSnapshot, GuildSnapshot, OverwriteSnapshot, RoleSnapshot } from '../src/discord/structure/types.js';

const GUILD_ID = '100000000000000000';
const BOT_USER_ID = '500000000000000000';

/** Serveur actuel de l'utilisateur : un salon « général » et un vocal, sans catégorie. */
function currentGuild(): GuildSnapshot {
  return {
    id: GUILD_ID,
    name: 'Community Hub',
    everyoneRoleId: GUILD_ID,
    botRoleId: '300000000000000000',
    settings: { verificationLevel: 1, mfaLevel: 0, explicitContentFilter: 0, defaultMessageNotifications: 0 },
    roles: [
      { id: GUILD_ID, name: '@everyone', position: 0, permissions: P.ViewChannel | P.SendMessages, managed: false },
      { id: '300000000000000000', name: 'Community Hub Bot', position: 1, permissions: 0n, managed: true },
    ],
    channels: [
      { id: '600000000000000001', name: 'général', kind: 'text', parentId: null, overwrites: [] },
      { id: '600000000000000002', name: 'Général', kind: 'voice', parentId: null, overwrites: [] },
    ],
  };
}

const find = (name: string): TargetChannel =>
  TARGET_CATEGORIES.flatMap((c) => c.channels).find((c) => c.name === name)!;

/**
 * Simule l'exécution du plan sur l'instantané (comme le ferait Discord), pour vérifier
 * que le résultat passe l'audit. Les rôles créés arrivent en bas de la liste.
 */
function simulateApply(guild: GuildSnapshot, actions: readonly SetupAction[]): GuildSnapshot {
  const roles: RoleSnapshot[] = guild.roles.map((r) => ({ ...r }));
  const channels: ChannelSnapshot[] = [...guild.channels];
  let next = 700000000000000000n;
  const roleIdByKey = new Map<string, string>();

  const resolve = (overwrites: Extract<SetupAction, { overwrites: unknown }>['overwrites']): OverwriteSnapshot[] =>
    overwrites.map((o) => ({
      id: o.target === 'everyone' ? GUILD_ID : o.target === 'bot' ? BOT_USER_ID : roleIdByKey.get(o.target)!,
      type: o.target === 'bot' ? 'member' : 'role',
      allow: o.allow,
      deny: o.deny,
    }));

  for (const action of actions) {
    if (action.type === 'createRole') {
      for (const r of roles) if (r.id !== GUILD_ID) (r as { position: number }).position += 1;
      const id = String(next++);
      roleIdByKey.set(action.role.key, id);
      roles.push({ id, name: action.role.name, position: 1, permissions: action.role.permissions, managed: false });
    } else if (action.type === 'createCategory') {
      channels.push({ id: String(next++), name: action.name, kind: 'category', parentId: null, overwrites: resolve(action.overwrites) });
    } else {
      const parent = channels.find((c) => c.kind === 'category' && c.name === action.category)!;
      channels.push({ id: String(next++), name: action.name, kind: action.kind, parentId: parent.id, overwrites: resolve(action.overwrites) });
    }
  }
  return { ...guild, roles, channels };
}

describe('buildSetupPlan', () => {
  it('sur le serveur actuel : crée tout sauf #général, et ne touche pas au vocal existant', () => {
    const plan = buildSetupPlan(currentGuild());
    const created = plan.actions.map((a) => (a.type === 'createRole' ? `role:${a.role.name}` : `${a.type}:${a.name}`));

    expect(created.filter((c) => c.startsWith('role:'))).toHaveLength(TARGET_ROLES.length);
    expect(created).toContain('createCategory:ADMINISTRATION');
    expect(created).toContain('createChannel:🚪・départs');
    expect(created.some((c) => c.includes('général'))).toBe(false);
    expect(plan.kept).toEqual(['#général']);
    expect(plan.untouched).toEqual(['🔊 Général']);
  });

  it('crée les rôles du plus haut au plus bas', () => {
    const names = buildSetupPlan(currentGuild()).actions.flatMap((a) => (a.type === 'createRole' ? [a.role.name] : []));
    expect(names).toEqual(TARGET_ROLES.map((r) => r.name));
  });

  it('est idempotent : relancé après construction, il ne crée plus rien', () => {
    const first = buildSetupPlan(currentGuild());
    const built = simulateApply(currentGuild(), first.actions);
    expect(buildSetupPlan(built).actions).toEqual([]);
  });

  it('le serveur construit passe la vérification ; seul reste le rôle du bot à descendre à la main', () => {
    const built = simulateApply(currentGuild(), buildSetupPlan(currentGuild()).actions);
    const critical = auditGuild(built).findings.filter((f) => f.severity === 'critique');
    expect(new Set(critical.map((f) => f.code))).toEqual(new Set(['bot.above_staff']));

    // Une fois le rôle du bot glissé sous « Recruteur » (étape manuelle 1) : plus aucun problème critique.
    const recruteur = built.roles.find((r) => r.name === 'Recruteur')!;
    const fixed = {
      ...built,
      roles: built.roles.map((r) => (r.id === built.botRoleId ? { ...r, position: recruteur.position - 0.5 } : r)),
    };
    expect(auditGuild(fixed).findings.filter((f) => f.severity === 'critique')).toEqual([]);
  });

  it('ne donne jamais la permission Administrateur', () => {
    expect(fullSetupPermissions() & P.Administrator).toBe(0n);
    for (const r of TARGET_ROLES) expect(r.permissions & P.Administrator).toBe(0n);
  });
});

describe('permissions des salons', () => {
  it('ferme les salons RH à @everyone et ne les ouvre qu\'au staff RH', () => {
    const ow = channelOverwrites(find('départs'));
    expect(ow.find((o) => o.target === 'everyone')).toMatchObject({ deny: P.ViewChannel });
    expect(ow.map((o) => o.target).sort()).toEqual(['administrateur', 'bot', 'everyone', 'fondateur', 'recruteur']);
  });

  it('#bienvenue est lisible par tous mais pas modifiable', () => {
    const everyone = channelOverwrites(find('bienvenue')).find((o) => o.target === 'everyone')!;
    expect(everyone.allow & P.ViewChannel).toBe(P.ViewChannel);
    expect(everyone.deny & P.SendMessages).toBe(P.SendMessages);
  });

  it('lecture seule pour les candidats sur #arma3-halo, écriture pour les membres', () => {
    const ow = channelOverwrites(find('arma3-halo'));
    expect(ow.find((o) => o.target === 'candidat')!.deny & P.SendMessages).toBe(P.SendMessages);
    expect(ow.find((o) => o.target === 'membre')!.allow & P.SendMessages).toBe(P.SendMessages);
  });

  it('le bot garde l\'accès aux salons qu\'il crée, même privés', () => {
    const bot = channelOverwrites(find('logs-rh')).find((o) => o.target === 'bot')!;
    expect(bot.allow & P.SendMessages).toBe(P.SendMessages);
  });

  it('la catégorie ADMINISTRATION est fermée à @everyone', () => {
    const admin = TARGET_CATEGORIES.find((c) => c.name === 'ADMINISTRATION')!;
    const ow = categoryOverwrites(admin.channels);
    expect(ow.find((o) => o.target === 'everyone')).toMatchObject({ deny: P.ViewChannel });
    expect(ow.some((o) => o.target === 'visiteur' || o.target === 'membre')).toBe(false);
  });
});

describe('affichage', () => {
  it('le plan en français indique qui voit les salons privés', () => {
    const text = renderPlan(buildSetupPlan(currentGuild()));
    expect(text).toContain('#🚪・départs — visible par : Fondateur, Administrateur, Recruteur');
    expect(text).toContain('ne supprime, ne renomme et ne déplace jamais rien');
  });

  it('le lien d\'invitation contient les bonnes permissions', () => {
    expect(inviteUrl('123', 8n)).toBe('https://discord.com/oauth2/authorize?client_id=123&scope=bot%20applications.commands&permissions=8');
  });
});

describe('#présentations', () => {
  it('seuls les candidats et le staff peuvent écrire', () => {
    const ow = channelOverwrites(find('présentations'));
    const canWrite = (t: string) => ((ow.find((o) => o.target === t)?.allow ?? 0n) & P.SendMessages) === P.SendMessages;
    expect(['candidat', 'fondateur', 'administrateur', 'moderateur', 'recruteur'].every(canWrite)).toBe(true);
    expect(canWrite('membre')).toBe(false);
    expect(canWrite('visiteur')).toBe(false);
    expect(ow.find((o) => o.target === 'membre')!.deny & P.SendMessages).toBe(P.SendMessages);
  });
});
