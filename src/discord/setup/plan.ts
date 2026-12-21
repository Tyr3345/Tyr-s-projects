import { PermissionFlagsBits as P } from 'discord.js';
import {
  decoratedName,
  normalizeName,
  TARGET_CATEGORIES,
  TARGET_ROLES,
  type Access,
  type AccessMap,
  type RoleKey,
  type TargetChannel,
  type TargetRole,
} from '../structure/target.js';
import type { GuildSnapshot } from '../structure/types.js';

/** Cible d'une permission de salon : un rôle du plan, @everyone, ou le bot lui-même. */
export type OverwriteTarget = RoleKey | 'everyone' | 'bot';

export interface OverwriteSpec {
  readonly target: OverwriteTarget;
  readonly allow: bigint;
  readonly deny: bigint;
}

export type SetupAction =
  | { readonly type: 'createRole'; readonly role: TargetRole }
  | { readonly type: 'createCategory'; readonly name: string; readonly overwrites: readonly OverwriteSpec[] }
  | {
      readonly type: 'createChannel';
      readonly name: string;
      readonly kind: 'text' | 'voice';
      readonly category: string;
      readonly overwrites: readonly OverwriteSpec[];
    };

export interface SetupPlan {
  readonly actions: readonly SetupAction[];
  /** Éléments déjà présents : réutilisés tels quels, jamais modifiés. */
  readonly kept: readonly string[];
  /** Éléments existants hors plan : laissés intacts. */
  readonly untouched: readonly string[];
  /** Permissions dont le bot a besoin pour exécuter ce plan. */
  readonly requiredPermissions: bigint;
}

const TEXT_READ_DENY = P.SendMessages | P.SendMessagesInThreads | P.CreatePublicThreads | P.CreatePrivateThreads;

export function overwriteBits(kind: 'text' | 'voice', access: Access): { allow: bigint; deny: bigint } {
  if (kind === 'voice') {
    return access === 'write'
      ? { allow: P.ViewChannel | P.Connect | P.Speak, deny: 0n }
      : { allow: P.ViewChannel, deny: P.Connect };
  }
  return access === 'write'
    ? { allow: P.ViewChannel | P.SendMessages | P.ReadMessageHistory, deny: 0n }
    : { allow: P.ViewChannel | P.ReadMessageHistory, deny: TEXT_READ_DENY };
}

const BOT_TEXT = P.ViewChannel | P.SendMessages | P.ReadMessageHistory | P.EmbedLinks;
const BOT_VOICE = P.ViewChannel | P.Connect;

/** Permissions d'un salon : tout est fermé par défaut, puis ouvert rôle par rôle. */
export function channelOverwrites(channel: TargetChannel): OverwriteSpec[] {
  const result: OverwriteSpec[] = [];
  const everyone = channel.access.everyone;
  result.push(
    everyone
      ? { target: 'everyone', ...overwriteBits(channel.kind, everyone) }
      : { target: 'everyone', allow: 0n, deny: P.ViewChannel },
  );
  for (const [key, access] of Object.entries(channel.access) as [RoleKey | 'everyone', Access][]) {
    if (key === 'everyone') continue;
    result.push({ target: key, ...overwriteBits(channel.kind, access) });
  }
  result.push({ target: 'bot', allow: channel.kind === 'text' ? BOT_TEXT : BOT_VOICE, deny: 0n });
  return result;
}

/** Une catégorie est visible par tout rôle ayant accès à au moins un de ses salons. */
export function categoryOverwrites(channels: readonly TargetChannel[]): OverwriteSpec[] {
  const visible = new Set<RoleKey | 'everyone'>();
  for (const c of channels) for (const key of Object.keys(c.access) as (keyof AccessMap)[]) visible.add(key);
  const result: OverwriteSpec[] = [
    visible.has('everyone')
      ? { target: 'everyone', allow: P.ViewChannel, deny: 0n }
      : { target: 'everyone', allow: 0n, deny: P.ViewChannel },
  ];
  for (const key of visible) if (key !== 'everyone') result.push({ target: key, allow: P.ViewChannel, deny: 0n });
  result.push({ target: 'bot', allow: P.ViewChannel, deny: 0n });
  return result;
}

/**
 * Calcule ce qu'il faut créer pour atteindre la structure cible.
 * Idempotent : ce qui existe déjà (même nom, accents et casse ignorés) est réutilisé et n'est jamais
 * modifié, déplacé, renommé ni supprimé. Fonction pure, sans appel Discord.
 */
export function buildSetupPlan(guild: GuildSnapshot): SetupPlan {
  const actions: SetupAction[] = [];
  const kept: string[] = [];
  const usedIds = new Set<string>();

  // Rôles : créés du plus haut au plus bas ; chaque nouveau rôle arrive en bas de la liste,
  // ce qui donne l'ordre voulu entre les rôles créés.
  for (const role of TARGET_ROLES) {
    const existing = guild.roles.find(
      (r) => r.id !== guild.everyoneRoleId && !r.managed && normalizeName(r.name) === normalizeName(role.name),
    );
    if (existing) {
      kept.push(`Rôle ${existing.name}`);
      usedIds.add(existing.id);
    } else {
      actions.push({ type: 'createRole', role });
    }
  }

  for (const category of TARGET_CATEGORIES) {
    const existingCategory = guild.channels.find(
      (c) => c.kind === 'category' && normalizeName(c.name) === normalizeName(category.name),
    );
    if (existingCategory) {
      kept.push(`Catégorie ${existingCategory.name}`);
      usedIds.add(existingCategory.id);
    } else {
      actions.push({ type: 'createCategory', name: category.name, overwrites: categoryOverwrites(category.channels) });
    }

    for (const channel of category.channels) {
      const existing = guild.channels.find(
        (c) => c.kind === channel.kind && normalizeName(c.name) === normalizeName(channel.name),
      );
      if (existing) {
        kept.push(channel.kind === 'text' ? `#${existing.name}` : `🔊 ${existing.name}`);
        usedIds.add(existing.id);
        continue;
      }
      actions.push({
        type: 'createChannel',
        name: decoratedName(channel),
        kind: channel.kind,
        category: category.name,
        overwrites: channelOverwrites(channel),
      });
    }
  }

  const untouched = [
    ...guild.roles
      .filter((r) => r.id !== guild.everyoneRoleId && !r.managed && !usedIds.has(r.id))
      .map((r) => `Rôle ${r.name}`),
    ...guild.channels
      .filter((c) => !usedIds.has(c.id) && c.kind !== 'other')
      .map((c) => (c.kind === 'text' ? `#${c.name}` : c.kind === 'voice' ? `🔊 ${c.name}` : `Catégorie ${c.name}`)),
  ];

  return { actions, kept, untouched, requiredPermissions: requiredPermissions(actions) };
}

function requiredPermissions(actions: readonly SetupAction[]): bigint {
  let bits = 0n;
  for (const action of actions) {
    if (action.type === 'createRole') {
      bits |= P.ManageRoles | action.role.permissions;
    } else {
      bits |= P.ManageChannels | P.ManageRoles | P.ViewChannel;
      for (const o of action.overwrites) bits |= o.allow | o.deny;
    }
  }
  return bits;
}

/** Toutes les permissions que le bot peut avoir à utiliser pour l'installation complète (lien d'invitation). */
export function fullSetupPermissions(): bigint {
  const empty: GuildSnapshot = {
    id: '0',
    name: '',
    everyoneRoleId: '0',
    botRoleId: null,
    settings: { verificationLevel: 0, mfaLevel: 0, explicitContentFilter: 0, defaultMessageNotifications: 0 },
    roles: [],
    channels: [],
  };
  return buildSetupPlan(empty).requiredPermissions;
}

export function inviteUrl(applicationId: string, permissions: bigint): string {
  return `https://discord.com/oauth2/authorize?client_id=${applicationId}&scope=bot%20applications.commands&permissions=${permissions}`;
}
