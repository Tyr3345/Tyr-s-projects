import { ChannelType, type Guild, type Role, type TextChannel } from 'discord.js';
import type { BotEnv } from '../config/env.js';
import { normalizeName } from '../discord/structure/target.js';
import type { DepartureService } from '../modules/departures/service.js';
import type { OnboardingService } from '../modules/onboarding/service.js';
import type { Db } from '../db/client.js';

/** Rôles autorisés à gérer les départs (ajout de motif). */
export const DEPARTURE_STAFF = ['fondateur', 'administrateur', 'recruteur'] as const;

export interface BotContext {
  readonly env: BotEnv;
  readonly db: Db;
  readonly guild: Guild;
  readonly onboarding: OnboardingService;
  readonly departures: DepartureService;
  readonly channels: {
    readonly welcome: TextChannel | null;
    readonly departures: TextChannel | null;
    readonly rhLogs: TextChannel | null;
  };
  readonly roles: {
    readonly visitor: Role | null;
    readonly candidate: Role | null;
  };
}

/** Retrouve les salons et rôles par leur nom (émojis, accents et casse ignorés). */
export async function resolveResources(guild: Guild): Promise<{ channels: BotContext['channels']; roles: BotContext['roles']; missing: string[] }> {
  const channels = await guild.channels.fetch();
  const roles = await guild.roles.fetch();
  const missing: string[] = [];

  const text = (name: string): TextChannel | null => {
    const found = channels.find((c) => c?.type === ChannelType.GuildText && normalizeName(c.name) === normalizeName(name));
    if (!found) missing.push(`#${name}`);
    return (found as TextChannel | undefined) ?? null;
  };
  const role = (name: string): Role | null => {
    const found = roles.find((r) => !r.managed && normalizeName(r.name) === normalizeName(name));
    if (!found) missing.push(`rôle ${name}`);
    return found ?? null;
  };

  return {
    channels: { welcome: text('bienvenue'), departures: text('départs'), rhLogs: text('logs-rh') },
    roles: { visitor: role('Visiteur'), candidate: role('Candidat') },
    missing,
  };
}

/** Vrai si l'un des rôles (par nom) fait partie des rôles autorisés. Contrôle fait côté serveur, à chaque action. */
export function hasAnyRole(roleNames: readonly string[], allowed: readonly string[]): boolean {
  const allowedSet = new Set(allowed.map(normalizeName));
  return roleNames.some((n) => allowedSet.has(normalizeName(n)));
}
