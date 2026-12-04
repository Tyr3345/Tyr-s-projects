import type { Guild } from 'discord.js';
import { decoratedName, hasEmoji, normalizeName, TARGET_CATEGORIES } from '../structure/target.js';
import type { GuildSnapshot } from '../structure/types.js';

export interface ChannelRename {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}

/**
 * Liste les salons du plan à renommer pour ajouter leur émoji.
 * Ne touche qu'au nom ; ignore les salons qui ont déjà un émoji (choix fait à la main) et ceux hors plan.
 * Fonction pure, sans appel Discord.
 */
export function buildEmojiRenames(guild: GuildSnapshot): ChannelRename[] {
  const renames: ChannelRename[] = [];
  for (const target of TARGET_CATEGORIES.flatMap((c) => c.channels)) {
    const to = decoratedName(target);
    for (const channel of guild.channels) {
      if (channel.kind !== target.kind || normalizeName(channel.name) !== normalizeName(target.name)) continue;
      if (channel.name === to || hasEmoji(channel.name)) continue;
      renames.push({ id: channel.id, from: channel.name, to });
    }
  }
  return renames;
}

export function renderRenames(renames: readonly ChannelRename[]): string {
  if (renames.length === 0) return '✅ Rien à renommer : tous les salons ont déjà leur émoji.';
  return [
    `Galoob va renommer ${renames.length} salon(s) (seul le nom change, pas les autorisations ni les messages) :`,
    '',
    ...renames.map((r) => `  ${r.from}  →  ${r.to}`),
  ].join('\n');
}

/** Renomme les salons un par un. S'arrête à la première erreur ; relancer reprend où il s'est arrêté. */
export async function applyRenames(
  guild: Guild,
  renames: readonly ChannelRename[],
  log: (line: string) => void,
): Promise<void> {
  let done = 0;
  for (const r of renames) {
    done++;
    const channel = await guild.channels.fetch(r.id);
    if (!channel) {
      log(`[${done}/${renames.length}] Salon introuvable (supprimé ?) : ${r.from} — ignoré`);
      continue;
    }
    await channel.setName(r.to, 'Community Hub — ajout des émojis (npm run discord:emojis)');
    log(`[${done}/${renames.length}] ${r.from} → ${r.to}`);
  }
}
