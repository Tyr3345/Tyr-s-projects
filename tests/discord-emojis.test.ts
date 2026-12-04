import { describe, expect, it } from 'vitest';
import { auditGuild } from '../src/discord/structure/compare.js';
import { buildEmojiRenames, renderRenames } from '../src/discord/setup/emojis.js';
import { buildSetupPlan } from '../src/discord/setup/plan.js';
import { decoratedName, hasEmoji, TARGET_CATEGORIES } from '../src/discord/structure/target.js';
import type { ChannelSnapshot, GuildSnapshot } from '../src/discord/structure/types.js';

const GUILD_ID = '100000000000000000';

function guildWith(channels: ChannelSnapshot[]): GuildSnapshot {
  return {
    id: GUILD_ID,
    name: 'Company-21',
    everyoneRoleId: GUILD_ID,
    botRoleId: null,
    settings: { verificationLevel: 2, mfaLevel: 1, explicitContentFilter: 2, defaultMessageNotifications: 1 },
    roles: [{ id: GUILD_ID, name: '@everyone', position: 0, permissions: 0n, managed: false }],
    channels,
  };
}

/** Serveur tel que construit par la première version (noms sans émoji). */
function builtWithoutEmojis(): ChannelSnapshot[] {
  let id = 800000000000000000n;
  return TARGET_CATEGORIES.flatMap((cat) => {
    const catId = String(id++);
    return [
      { id: catId, name: cat.name, kind: 'category' as const, parentId: null, overwrites: [] },
      ...cat.channels.map((c) => ({ id: String(id++), name: c.name, kind: c.kind, parentId: catId, overwrites: [] })),
    ];
  });
}

describe('émojis des salons', () => {
  it('formate les noms texte et vocaux', () => {
    expect(decoratedName({ name: 'annonces', kind: 'text' })).toBe('📢・annonces');
    expect(decoratedName({ name: 'Vocal Général', kind: 'voice' })).toBe('🔊 Vocal Général');
    expect(decoratedName({ name: 'inconnu', kind: 'text' })).toBe('inconnu');
  });

  it('chaque salon du plan a un émoji', () => {
    for (const c of TARGET_CATEGORIES.flatMap((cat) => cat.channels)) expect(hasEmoji(decoratedName(c))).toBe(true);
  });

  it('renomme tous les salons du plan construits sans émoji, et seulement eux', () => {
    const channels = builtWithoutEmojis();
    channels.push({ id: '900000000000000000', name: 'Général', kind: 'voice', parentId: null, overwrites: [] });
    const renames = buildEmojiRenames(guildWith(channels));
    const total = TARGET_CATEGORIES.reduce((n, c) => n + c.channels.length, 0);
    expect(renames).toHaveLength(total);
    expect(renames).toContainEqual(expect.objectContaining({ from: 'départs', to: '🚪・départs' }));
    expect(renames.some((r) => r.from === 'Général')).toBe(false);
  });

  it('respecte un émoji déjà choisi à la main et ne renomme pas deux fois', () => {
    const channels = builtWithoutEmojis().map((c) =>
      c.name === 'annonces' ? { ...c, name: '📣・annonces' } : c.name === 'logs' ? { ...c, name: '📋・logs' } : c,
    );
    const renames = buildEmojiRenames(guildWith(channels));
    expect(renames.some((r) => r.from === '📣・annonces' || r.from === '📋・logs')).toBe(false);
    expect(renames).toHaveLength(TARGET_CATEGORIES.reduce((n, c) => n + c.channels.length, 0) - 2);

    const after = channels.map((c) => ({ ...c, name: renames.find((r) => r.id === c.id)?.to ?? c.name }));
    expect(buildEmojiRenames(guildWith(after))).toEqual([]);
  });

  it('après renommage, l\'audit et la construction reconnaissent toujours les salons', () => {
    const channels = builtWithoutEmojis();
    const renames = buildEmojiRenames(guildWith(channels));
    const after = guildWith(channels.map((c) => ({ ...c, name: renames.find((r) => r.id === c.id)?.to ?? c.name })));
    expect(auditGuild(after).channelsMissing).toEqual([]);
    expect(buildSetupPlan(after).actions.filter((a) => a.type !== 'createRole')).toEqual([]);
  });

  it('affiche avant → après', () => {
    expect(renderRenames([{ id: '1', from: 'départs', to: '🚪・départs' }])).toContain('départs  →  🚪・départs');
    expect(renderRenames([])).toContain('Rien à renommer');
  });
});
