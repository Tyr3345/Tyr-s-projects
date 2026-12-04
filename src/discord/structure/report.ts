import type { AuditResult, Severity } from './compare.js';

const LABELS: Record<Severity, string> = {
  critique: '🔴 Critique',
  attention: '🟠 Attention',
  info: '🔵 Info',
};

/** Produit le rapport d'audit en Markdown. Ne contient aucun secret ni donnée de membre. */
export function renderReport(result: AuditResult, generatedAt: Date): string {
  const lines: string[] = [];
  const count = (s: Severity): number => result.findings.filter((f) => f.severity === s).length;

  lines.push(`# Audit Discord — ${escapeMd(result.guildName)}`);
  lines.push('');
  lines.push(`Généré le ${generatedAt.toISOString()} · lecture seule, aucune modification effectuée.`);
  lines.push('');
  lines.push(`**Résumé :** ${count('critique')} critique(s), ${count('attention')} point(s) d'attention, ${count('info')} info(s).`);
  lines.push('');

  lines.push('## Constats');
  lines.push('');
  if (result.findings.length === 0) {
    lines.push('Aucun constat.');
  } else {
    for (const f of result.findings) lines.push(`- ${LABELS[f.severity]} — ${escapeMd(f.message)} \`${f.code}\``);
  }
  lines.push('');

  section(lines, 'Rôles présents', result.rolesFound);
  section(lines, 'Rôles à créer', result.rolesMissing);
  section(lines, 'Salons présents', result.channelsFound);
  section(lines, 'Salons et catégories à créer', result.channelsMissing);
  section(lines, 'Existant hors plan (conservé, aucune suppression proposée)', result.channelsOutsidePlan);

  lines.push('## Limites de cet audit');
  lines.push('');
  lines.push('- La visibilité est calculée rôle par rôle ; les exceptions individuelles par membre sont seulement comptées.');
  lines.push('- Les règles AutoMod ne sont pas lues (cela exigerait la permission « Gérer le serveur »).');
  lines.push('- Le plan cible est une proposition : les accès « à confirmer » ne sont pas signalés.');
  lines.push('');
  return lines.join('\n');
}

function section(lines: string[], title: string, items: readonly string[]): void {
  lines.push(`## ${title} (${items.length})`);
  lines.push('');
  lines.push(items.length === 0 ? '_Aucun._' : items.map((i) => `- ${escapeMd(i)}`).join('\n'));
  lines.push('');
}

function escapeMd(text: string): string {
  return text.replace(/([\\`*_[\]<>|])/g, '\\$1');
}
