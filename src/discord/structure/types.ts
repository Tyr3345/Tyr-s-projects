/**
 * Instantané du serveur, indépendant de discord.js.
 * La logique de comparaison ne travaille que sur ces types, ce qui permet de la tester sans Discord.
 */

export interface RoleSnapshot {
  readonly id: string;
  readonly name: string;
  /** Position dans la hiérarchie : plus grand = plus haut. */
  readonly position: number;
  readonly permissions: bigint;
  /** Rôle géré par une intégration (bot, boost…), non attribuable à la main. */
  readonly managed: boolean;
}

export interface OverwriteSnapshot {
  readonly id: string;
  readonly type: 'role' | 'member';
  readonly allow: bigint;
  readonly deny: bigint;
}

export type ChannelKind = 'category' | 'text' | 'voice' | 'other';

export interface ChannelSnapshot {
  readonly id: string;
  readonly name: string;
  readonly kind: ChannelKind;
  readonly parentId: string | null;
  readonly overwrites: readonly OverwriteSnapshot[];
}

export interface GuildSettingsSnapshot {
  /** 0 aucun, 1 faible, 2 moyen, 3 élevé, 4 très élevé */
  readonly verificationLevel: number;
  /** 0 aucun, 1 2FA exigée pour la modération */
  readonly mfaLevel: number;
  /** 0 désactivé, 1 membres sans rôle, 2 tous les membres */
  readonly explicitContentFilter: number;
  /** 0 tous les messages, 1 mentions uniquement */
  readonly defaultMessageNotifications: number;
}

export interface GuildSnapshot {
  readonly id: string;
  readonly name: string;
  /** L'identifiant du rôle @everyone est égal à celui du serveur. */
  readonly everyoneRoleId: string;
  /** Rôle géré du bot d'audit lui-même, s'il est connu. */
  readonly botRoleId: string | null;
  readonly settings: GuildSettingsSnapshot;
  readonly roles: readonly RoleSnapshot[];
  readonly channels: readonly ChannelSnapshot[];
}
