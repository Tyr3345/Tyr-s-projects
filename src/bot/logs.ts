import { PermissionFlagsBits, type TextChannel } from 'discord.js';
import type { BotContext } from './context.js';

/** Vrai si Galoob peut joindre une image dans ce salon (sinon ses messages partent sans image). */
export function canAttach(channel: TextChannel): boolean {
  const me = channel.guild.members.me;
  return !!me && !!channel.permissionsFor(me)?.has(PermissionFlagsBits.AttachFiles | PermissionFlagsBits.EmbedLinks);
}

/** Écrit une ligne dans #logs-rh (salon privé du staff RH). N'échoue jamais : un log raté ne bloque pas l'action. */
export async function logRh(ctx: BotContext, line: string): Promise<void> {
  if (!ctx.channels.rhLogs) return;
  await ctx.channels.rhLogs.send({ content: line, allowedMentions: { parse: [] } }).catch((error: unknown) => {
    console.error('Impossible d\'écrire dans #logs-rh :', error instanceof Error ? error.message : error);
  });
}
