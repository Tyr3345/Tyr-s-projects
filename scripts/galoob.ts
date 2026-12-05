/**
 * Galoob en mode permanent : accueil des nouveaux, règlement, départs.
 * Usage : npm run galoob   (Ctrl+C pour arrêter)
 */
import { ConfigError, loadDotEnv, readBotEnv } from '../src/config/env.js';
import { startGaloob } from '../src/bot/galoob.js';
import { explainError } from '../src/discord/connect.js';

async function main(): Promise<void> {
  loadDotEnv();
  const env = readBotEnv();
  const bot = await startGaloob(env);
  const shutdown = (): void => {
    console.log('\nArrêt de Galoob…');
    bot.stop().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError) console.error(error.message);
  else if (error instanceof Error && /disallowed intents/i.test(error.message)) {
    console.error('Discord refuse la connexion : activez « Server Members Intent » dans le Developer Portal (onglet Bot), puis relancez.');
  } else console.error('❌ Échec :', explainError(error));
  process.exitCode = 1;
});
