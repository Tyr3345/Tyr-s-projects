import { PermissionFlagsBits } from 'discord.js';
import type { ChannelSnapshot, GuildSnapshot, RoleSnapshot } from './types.js';

export const ADMINISTRATOR = PermissionFlagsBits.Administrator;
export const VIEW_CHANNEL = PermissionFlagsBits.ViewChannel;

export function hasAdministrator(role: RoleSnapshot): boolean {
  return (role.permissions & ADMINISTRATOR) === ADMINISTRATOR;
}

/**
 * Indique si un membre ne possédant QUE `role` (en plus de @everyone) voit le salon.
 * Suit l'algorithme de Discord : permissions de base → overwrite @everyone → overwrite du rôle.
 * Limites : les exceptions individuelles (overwrites de membre) et le cumul de plusieurs rôles
 * ne sont pas évalués ici ; ils sont signalés à part dans le rapport.
 */
export function roleCanView(guild: GuildSnapshot, role: RoleSnapshot, channel: ChannelSnapshot): boolean {
  const everyone = guild.roles.find((r) => r.id === guild.everyoneRoleId);
  let perms = (everyone?.permissions ?? 0n) | role.permissions;
  if ((perms & ADMINISTRATOR) === ADMINISTRATOR) return true;

  const everyoneOw = channel.overwrites.find((o) => o.type === 'role' && o.id === guild.everyoneRoleId);
  if (everyoneOw) perms = (perms & ~everyoneOw.deny) | everyoneOw.allow;

  if (role.id !== guild.everyoneRoleId) {
    const roleOw = channel.overwrites.find((o) => o.type === 'role' && o.id === role.id);
    if (roleOw) perms = (perms & ~roleOw.deny) | roleOw.allow;
  }
  return (perms & VIEW_CHANNEL) === VIEW_CHANNEL;
}
