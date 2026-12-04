/**
 * Audit Discord en LECTURE SEULE.
 * Se connecte, lit rôles / salons / permissions, compare à la structure cible et écrit un rapport
 * dans reports/. N'effectue aucune modification sur le serveur et n'enregistre aucune commande.
 *
 * Usage : npm run audit:discord
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { ConfigError, loadDotEnv, readDiscordAuditEnv } from '../src/config/env.js';
import { auditGuild } from '../src/discord/structure/compare.js';
import { renderReport } from '../src/discord/structure/report.js';
import { takeGuildSnapshot } from '../src/discord/structure/snapshot.js';

const LOGIN_TIMEOUT_MS = 30_000;

async function main(): Promise<void> {
  loadDotEnv();
  const env = readDiscordAuditEnv();

  // Seul l'intent « Guilds » est demandé : pas d'accès aux messages ni à la liste des membres.
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  let timer: NodeJS.Timeout | undefined;
  try {
    const ready = new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Connexion à Discord trop longue (30 s).')), LOGIN_TIMEOUT_MS);
      client.once(Events.ClientReady, () => resolve());
    });
    ready.catch(() => undefined); // évite un rejet non géré si login() échoue avant
    await client.login(env.token);
    await ready;
    console.log(`Connecté en tant que ${client.user?.tag ?? 'bot'}.`);

    const guild = await client.guilds.fetch(env.guildId).catch(() => null);
    if (!guild) {
      throw new Error('Serveur introuvable : vérifiez DISCORD_GUILD_ID et que le bot a bien été invité sur le serveur.');
    }

    const snapshot = await takeGuildSnapshot(guild);
    const result = auditGuild(snapshot);
    const now = new Date();
    const report = renderReport(result, now);

    await mkdir('reports', { recursive: true });
    const file = join('reports', `discord-audit-${now.toISOString().replace(/[:.]/g, '-')}.md`);
    await writeFile(file, report, 'utf8');

    const critical = result.findings.filter((f) => f.severity === 'critique').length;
    console.log(`Audit terminé : ${result.findings.length} constat(s), dont ${critical} critique(s).`);
    console.log(`Rapport : ${file}`);
  } finally {
    clearTimeout(timer);
    await client.destroy();
  }
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError) {
    console.error(error.message);
  } else if (error instanceof Error && /TokenInvalid|invalid token/i.test(`${error.name} ${error.message}`)) {
    console.error('Token Discord refusé : régénérez-le dans le Developer Portal et mettez à jour .env.');
  } else {
    console.error('Échec de l\'audit :', error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
