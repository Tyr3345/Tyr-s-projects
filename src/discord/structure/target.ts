/**
 * Structure Discord cible de Community Hub (voir docs/discord-structure.md).
 * PROPOSITION non encore validée : les points « à confirmer » sont dans `optionalViewers`
 * et ne déclenchent pas d'alerte.
 */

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
  /** Proposé par l'audit mais absent du cahier des charges initial. */
  readonly proposed?: boolean;
}

/** Ordre attendu de la hiérarchie, du plus haut au plus bas. */
export const TARGET_ROLES: readonly TargetRole[] = [
  { key: 'fondateur', name: 'Fondateur', group: 'staff' },
  { key: 'administrateur', name: 'Administrateur', group: 'staff' },
  { key: 'moderateur', name: 'Modérateur', group: 'staff' },
  { key: 'recruteur', name: 'Recruteur', group: 'staff' },
  { key: 'bots', name: 'Bots', group: 'technique' },
  { key: 'membre', name: 'Membre', group: 'communaute' },
  { key: 'terrium', name: 'Terrium', group: 'communaute', proposed: true },
  { key: 'candidat', name: 'Candidat', group: 'communaute' },
  { key: 'visiteur', name: 'Visiteur', group: 'communaute' },
  { key: 'quarantaine', name: 'Quarantaine', group: 'securite', proposed: true },
];

/** Seul rôle autorisé à porter la permission « Administrateur ». */
export const ADMINISTRATOR_ALLOWED: readonly RoleKey[] = ['fondateur'];

export interface TargetChannel {
  readonly name: string;
  readonly kind: 'text' | 'voice';
  /**
   * Salon privé : seuls ces rôles doivent pouvoir le voir.
   * Absent = salon non contrôlé par l'audit d'exposition.
   */
  readonly viewers?: readonly RoleKey[];
  /** Rôles dont l'accès reste à confirmer : ni exigés ni signalés. */
  readonly optionalViewers?: readonly RoleKey[];
}

export interface TargetCategory {
  readonly name: string;
  readonly private: boolean;
  readonly channels: readonly TargetChannel[];
}

const ADMIN_STAFF: readonly RoleKey[] = ['fondateur', 'administrateur'];
const RH: readonly RoleKey[] = [...ADMIN_STAFF, 'recruteur'];

export const TARGET_CATEGORIES: readonly TargetCategory[] = [
  {
    name: 'INFORMATIONS',
    private: false,
    channels: [
      { name: 'bienvenue', kind: 'text' },
      { name: 'annonces', kind: 'text' },
      { name: 'bibliothèque', kind: 'text' },
      { name: 'liens-utiles', kind: 'text' },
      { name: 'site-communauté', kind: 'text' },
    ],
  },
  {
    name: 'COMMUNAUTÉ',
    private: false,
    channels: [
      { name: 'général', kind: 'text' },
      { name: 'présentations', kind: 'text' },
      { name: 'partage', kind: 'text' },
      { name: 'screenshots-et-clips', kind: 'text' },
      { name: 'Vocal Général', kind: 'voice' },
      { name: 'Vocal Détente', kind: 'voice' },
    ],
  },
  {
    name: 'NOS UNIVERS',
    private: false,
    channels: [
      { name: 'arma3-halo', kind: 'text' },
      { name: 'chroniques-de-terrium', kind: 'text' },
      { name: 'Vocal Opérations-et-événements', kind: 'voice' },
    ],
  },
  {
    name: 'ASSISTANCE',
    private: false,
    channels: [
      { name: 'recrutement', kind: 'text' },
      { name: 'aide-et-support', kind: 'text' },
      { name: 'tickets', kind: 'text' },
    ],
  },
  {
    name: 'ADMINISTRATION',
    private: true,
    channels: [
      {
        name: 'staff',
        kind: 'text',
        viewers: [...ADMIN_STAFF, 'moderateur', 'recruteur'],
      },
      { name: 'modération', kind: 'text', viewers: [...ADMIN_STAFF, 'moderateur'] },
      { name: 'logs', kind: 'text', viewers: ADMIN_STAFF, optionalViewers: ['moderateur'] },
      { name: 'validation-arrivées', kind: 'text', viewers: RH },
      { name: 'départs', kind: 'text', viewers: RH, optionalViewers: ['moderateur'] },
      { name: 'suivi-recrutement', kind: 'text', viewers: RH },
      { name: 'entretiens-formations', kind: 'text', viewers: RH },
      { name: 'dossiers-membres', kind: 'text', viewers: RH },
      { name: 'logs-rh', kind: 'text', viewers: RH },
      {
        name: 'Vocal Réunion-staff',
        kind: 'voice',
        viewers: [...ADMIN_STAFF, 'moderateur', 'recruteur'],
      },
      { name: 'Vocal Entretiens', kind: 'voice', viewers: RH },
    ],
  },
];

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
