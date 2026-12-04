/**
 * Vérification du serveur Discord en LECTURE SEULE.
 * Lit rôles / salons / permissions, compare à la structure cible et écrit un rapport dans reports/.
 * N'effectue aucune modification sur le serveur.
 *
 * Usage : npm run discord:verifier
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ConfigError, loadDotEnv, readDiscordAuditEnv } from '../src/config/env.js';
import { explainError, NotInGuildError, withGuild } from '../src/discord/connect.js';
import { auditGuild } from '../src/discord/structure/compare.js';
import { renderReport } from '../src/discord/structure/report.js';
import { takeGuildSnapshot } from '../src/discord/structure/snapshot.js';

async function main(): Promise<void> {
  loadDotEnv();
  const env = readDiscordAuditEnv();

  await withGuild(env.token, env.guildId, async (guild) => {
    const result = auditGuild(await takeGuildSnapshot(guild));
    const now = new Date();
    await mkdir('reports', { recursive: true });
    const file = join('reports', `discord-audit-${now.toISOString().replace(/[:.]/g, '-')}.md`);
    await writeFile(file, renderReport(result, now), 'utf8');

    const critical = result.findings.filter((f) => f.severity === 'critique').length;
    console.log(`Vérification terminée : ${result.findings.length} constat(s), dont ${critical} critique(s).`);
    console.log(`Rapport : ${file}`);
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError || error instanceof NotInGuildError ? error.message : `❌ Échec : ${explainError(error)}`);
  process.exitCode = 1;
});
