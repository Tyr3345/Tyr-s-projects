import { PermissionsBitField } from 'discord.js';
import { TARGET_ROLES, type RoleKey } from '../structure/target.js';
import type { OverwriteSpec, SetupPlan } from './plan.js';

const ROLE_NAMES = new Map<RoleKey, string>(TARGET_ROLES.map((r) => [r.key, r.name]));

/** Résumé lisible de qui voit un salon. */
export function describeVisibility(overwrites: readonly OverwriteSpec[]): string {
  const view = PermissionsBitField.Flags.ViewChannel;
  const everyone = overwrites.find((o) => o.target === 'everyone');
  if (everyone && (everyone.allow & view) === view) return 'visible par tout le monde';
  const names = overwrites
    .filter((o) => o.target !== 'everyone' && o.target !== 'bot' && (o.allow & view) === view)
    .map((o) => ROLE_NAMES.get(o.target as RoleKey) ?? o.target);
  return names.length > 0 ? `visible par : ${names.join(', ')}` : 'visible par personne';
}

/** Texte en français simple, affiché avant toute construction. */
export function renderPlan(plan: SetupPlan): string {
  const lines: string[] = [];
  if (plan.actions.length === 0) {
    lines.push('✅ Rien à créer : la structure est déjà complète.');
  } else {
    lines.push(`Voici ce que le bot va créer (${plan.actions.length} élément(s)) :`, '');
    for (const a of plan.actions) {
      if (a.type === 'createRole') {
        lines.push(`  + Rôle « ${a.role.name} »`);
      } else if (a.type === 'createCategory') {
        lines.push('', `  + Catégorie ${a.name}`);
      } else {
        const label = a.kind === 'text' ? `#${a.name}` : `🔊 ${a.name}`;
        lines.push(`      + ${label} — ${describeVisibility(a.overwrites)}`);
      }
    }
  }
  if (plan.kept.length > 0) {
    lines.push('', 'Déjà présent, réutilisé SANS modification :', ...plan.kept.map((k) => `  = ${k}`));
  }
  if (plan.untouched.length > 0) {
    lines.push('', 'Existant hors plan, laissé intact :', ...plan.untouched.map((k) => `  · ${k}`));
  }
  lines.push('', 'Le bot ne supprime, ne renomme et ne déplace jamais rien.');
  return lines.join('\n');
}

/** Étapes à faire à la main après la construction. */
export function renderAfterSteps(): string {
  return [
    'À faire maintenant, à la main (2 minutes) :',
    '  1. Paramètres du serveur → Rôles : faites glisser le rôle du bot JUSTE SOUS « Recruteur ».',
    '     (Ainsi le bot ne pourra jamais donner un rôle du staff.)',
    '  2. Donnez-vous le rôle « Fondateur », et les rôles staff aux bonnes personnes.',
    '  3. Paramètres du serveur → Sécurité : activez la 2FA pour la modération',
    '     et mettez le niveau de vérification sur « Moyen ».',
    '  4. Vos anciens salons (hors plan) n\'ont pas été touchés : supprimez-les ou rangez-les si vous voulez.',
  ].join('\n');
}

export function permissionNames(bits: bigint): string[] {
  return new PermissionsBitField(bits).toArray();
}
