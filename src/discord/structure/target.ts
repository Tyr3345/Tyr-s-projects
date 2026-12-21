/**
 * Structure Discord cible de Community Hub (voir docs/discord-structure.md).
 * Source unique utilisée par l'audit (lecture seule) ET par l'installation (création).
 *
 * Réglages par défaut retenus pour les questions encore ouvertes (modifiables ici) :
 *  - Candidat : lecture seule sur #arma3-halo ;
 *  - #chroniques-de-terrium et son contenu : rôle Terrium uniquement (+ staff) ;
 *  - Modérateur : voit #logs, ne voit pas #départs ni les salons RH ;
 *  - rôle Quarantaine créé (aucun accès).
 */
import { PermissionFlagsBits as P } from 'discord.js';

export type RoleKey =
  | 'fondateur'
  | 'administrateur'
  | 'moderateur'
  | 'recruteur'
  | 'bots'
  | 'membre'
  | 'terrium'
  | 'candidat'
  | 'visiteur'
  | 'quarantaine';

export type RoleGroup = 'staff' | 'technique' | 'communaute' | 'securite';

export interface TargetRole {
  readonly key: RoleKey;
  readonly name: string;
  readonly group: RoleGroup;
  /** Permissions globales attribuées à la création. */
  readonly permissions: bigint;
  /** Affiché séparément dans la liste des membres. */
  readonly hoist: boolean;
  /** Proposé par l'audit mais absent du cahier des charges initial. */
  readonly proposed?: boolean;
}

const MODERATION = P.KickMembers | P.BanMembers | P.ModerateMembers | P.ManageMessages | P.ManageThreads
  | P.MuteMembers | P.MoveMembers | P.ManageNicknames | P.ViewAuditLog;

/**
 * Ordre attendu de la hiérarchie, du plus haut au plus bas.
 * Aucun rôle ne reçoit « Administrateur » : le Fondateur est propriétaire du serveur et a déjà tous les droits.
 */
export const TARGET_ROLES: readonly TargetRole[] = [
  { key: 'fondateur', name: 'Fondateur', group: 'staff', permissions: 0n, hoist: true },
  {
    key: 'administrateur',
    name: 'Administrateur',
    group: 'staff',
    permissions: MODERATION | P.ManageChannels | P.ManageRoles | P.MentionEveryone | P.ManageEvents,
    hoist: true,
  },
  { key: 'moderateur', name: 'Modérateur', group: 'staff', permissions: MODERATION, hoist: true },
  { key: 'recruteur', name: 'Recruteur', group: 'staff', permissions: P.MoveMembers, hoist: true },
  { key: 'bots', name: 'Bots', group: 'technique', permissions: 0n, hoist: false },
  { key: 'membre', name: 'Membre', group: 'communaute', permissions: 0n, hoist: true },
  { key: 'terrium', name: 'Terrium', group: 'communaute', permissions: 0n, hoist: false, proposed: true },
  { key: 'candidat', name: 'Candidat', group: 'communaute', permissions: 0n, hoist: false },
  { key: 'visiteur', name: 'Visiteur', group: 'communaute', permissions: 0n, hoist: false },
  { key: 'quarantaine', name: 'Quarantaine', group: 'securite', permissions: 0n, hoist: false, proposed: true },
];

/** Seul rôle toléré avec la permission « Administrateur » (l'audit signale les autres). */
export const ADMINISTRATOR_ALLOWED: readonly RoleKey[] = ['fondateur'];

/** `read` : voir sans écrire (texte) ; `write` : voir et écrire / se connecter et parler (vocal). */
export type Access = 'read' | 'write';
export type AccessMap = Partial<Record<RoleKey | 'everyone', Access>>;

export interface TargetChannel {
  readonly name: string;
  readonly kind: 'text' | 'voice';
  /** Qui voit le salon et comment. Tout rôle absent (et @everyone par défaut) ne le voit pas. */
  readonly access: AccessMap;
  /** Salon privé contrôlé par l'audit d'exposition : seuls les rôles de `access` doivent le voir. */
  readonly private?: boolean;
}

export interface TargetCategory {
  readonly name: string;
  readonly private: boolean;
  readonly channels: readonly TargetChannel[];
}

// Raccourcis d'accès
const STAFF_W: AccessMap = { fondateur: 'write', administrateur: 'write', moderateur: 'write', recruteur: 'write' };
const PUBLIC_R: AccessMap = { visiteur: 'read', candidat: 'read', membre: 'read' };
const PUBLIC_W: AccessMap = { visiteur: 'write', candidat: 'write', membre: 'write' };
const RH_W: AccessMap = { fondateur: 'write', administrateur: 'write', recruteur: 'write' };
const RH_R: AccessMap = { fondateur: 'read', administrateur: 'read', recruteur: 'read' };

export const TARGET_CATEGORIES: readonly TargetCategory[] = [
  {
    name: 'INFORMATIONS',
    private: false,
    channels: [
      { name: 'bienvenue', kind: 'text', access: { everyone: 'read', ...STAFF_W } },
      {
        name: 'annonces',
        kind: 'text',
        access: { ...PUBLIC_R, ...STAFF_W, moderateur: 'read', recruteur: 'read' },
      },
      { name: 'bibliothèque', kind: 'text', access: { ...PUBLIC_R, ...STAFF_W } },
      { name: 'liens-utiles', kind: 'text', access: { ...PUBLIC_R, ...STAFF_W } },
      { name: 'site-communauté', kind: 'text', access: { ...PUBLIC_R, ...STAFF_W } },
    ],
  },
  {
    name: 'COMMUNAUTÉ',
    private: false,
    channels: [
      { name: 'général', kind: 'text', access: { ...PUBLIC_W, ...STAFF_W } },
      // Seuls les nouveaux (Candidat) et le staff écrivent ; Visiteur et Membre lisent.
      { name: 'présentations', kind: 'text', access: { visiteur: 'read', candidat: 'write', membre: 'read', ...STAFF_W } },
      { name: 'partage', kind: 'text', access: { ...PUBLIC_W, ...STAFF_W } },
      { name: 'screenshots-et-clips', kind: 'text', access: { ...PUBLIC_W, ...STAFF_W } },
      { name: 'Vocal Général', kind: 'voice', access: { ...PUBLIC_W, ...STAFF_W } },
      { name: 'Vocal Détente', kind: 'voice', access: { ...PUBLIC_W, ...STAFF_W } },
    ],
  },
  {
    name: 'NOS UNIVERS',
    private: false,
    channels: [
      { name: 'arma3-halo', kind: 'text', access: { candidat: 'read', membre: 'write', ...STAFF_W } },
      // Annonces d'opérations Halo : seul Galoob écrit ; on répond avec les boutons (pas besoin d'écrire).
      {
        name: 'opérations',
        kind: 'text',
        access: { candidat: 'read', membre: 'read', fondateur: 'read', administrateur: 'read', moderateur: 'read', recruteur: 'read' },
      },
      { name: 'chroniques-de-terrium', kind: 'text', access: { terrium: 'write', ...STAFF_W } },
      {
        name: 'Vocal Opérations-et-événements',
        kind: 'voice',
        access: { membre: 'write', terrium: 'write', ...STAFF_W },
      },
    ],
  },
  {
    name: 'ASSISTANCE',
    private: false,
    channels: [
      { name: 'recrutement', kind: 'text', access: { ...PUBLIC_R, ...STAFF_W } },
      { name: 'aide-et-support', kind: 'text', access: { ...PUBLIC_W, ...STAFF_W } },
      { name: 'tickets', kind: 'text', access: { ...PUBLIC_R, ...STAFF_W } },
    ],
  },
  {
    name: 'ADMINISTRATION',
    private: true,
    channels: [
      { name: 'staff', kind: 'text', private: true, access: STAFF_W },
      {
        name: 'modération',
        kind: 'text',
        private: true,
        access: { fondateur: 'write', administrateur: 'write', moderateur: 'write' },
      },
      {
        name: 'logs',
        kind: 'text',
        private: true,
        access: { fondateur: 'read', administrateur: 'read', moderateur: 'read' },
      },
      { name: 'validation-arrivées', kind: 'text', private: true, access: RH_W },
      { name: 'départs', kind: 'text', private: true, access: RH_W },
      { name: 'suivi-recrutement', kind: 'text', private: true, access: RH_W },
      { name: 'entretiens-formations', kind: 'text', private: true, access: RH_W },
      { name: 'dossiers-membres', kind: 'text', private: true, access: RH_W },
      { name: 'logs-rh', kind: 'text', private: true, access: RH_R },
      { name: 'Vocal Réunion-staff', kind: 'voice', private: true, access: STAFF_W },
      { name: 'Vocal Entretiens', kind: 'voice', private: true, access: RH_W },
    ],
  },
];

/**
 * Émoji affiché devant chaque salon. Purement décoratif : la reconnaissance des salons ignore les émojis,
 * donc l'audit et la construction fonctionnent avec ou sans.
 */
export const CHANNEL_EMOJIS: Readonly<Record<string, string>> = {
  bienvenue: '👋',
  annonces: '📢',
  'bibliothèque': '📚',
  'liens-utiles': '🔗',
  'site-communauté': '🌐',
  'général': '💬',
  'présentations': '🙋',
  partage: '📎',
  'screenshots-et-clips': '📸',
  'Vocal Général': '🔊',
  'Vocal Détente': '☕',
  'arma3-halo': '🪖',
  'opérations': '📅',
  'chroniques-de-terrium': '📜',
  'Vocal Opérations-et-événements': '🎯',
  recrutement: '📝',
  'aide-et-support': '🆘',
  tickets: '🎫',
  staff: '👥',
  'modération': '🔨',
  logs: '📋',
  'validation-arrivées': '✅',
  'départs': '🚪',
  'suivi-recrutement': '📈',
  'entretiens-formations': '🎓',
  'dossiers-membres': '📁',
  'logs-rh': '🧾',
  'Vocal Réunion-staff': '📞',
  'Vocal Entretiens': '🤝',
};

/** Nom affiché sur Discord : « 📢・annonces » pour un salon texte, « 🔊 Vocal Général » pour un vocal. */
export function decoratedName(channel: Pick<TargetChannel, 'name' | 'kind'>): string {
  const emoji = CHANNEL_EMOJIS[channel.name];
  if (!emoji) return channel.name;
  return channel.kind === 'text' ? `${emoji}・${channel.name}` : `${emoji} ${channel.name}`;
}

/** Vrai si le nom contient déjà un émoji (choix fait à la main, à respecter). */
export function hasEmoji(name: string): boolean {
  return /\p{Extended_Pictographic}/u.test(name);
}

/** Rôles autorisés à voir un salon (hors @everyone). */
export function viewersOf(channel: TargetChannel): RoleKey[] {
  return (Object.keys(channel.access) as (RoleKey | 'everyone')[]).filter(
    (k): k is RoleKey => k !== 'everyone',
  );
}

/**
 * Normalise un nom pour comparer sans tenir compte de la casse, des accents,
 * des espaces, des émojis et des séparateurs décoratifs (ex. « 📢・Annonces » → « annonces »).
 */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
