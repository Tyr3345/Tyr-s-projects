/**
 * Ajoute un émoji devant le nom des salons du plan.
 *
 *   npm run discord:emojis:simuler  → affiche « avant → après », NE MODIFIE RIEN
 *   npm run discord:emojis          → affiche la liste, demande de taper OUI, puis renomme
 *
 * Seul le nom change : autorisations, messages et salons hors plan ne sont pas touchés.
 */
import { createInterface } from 'node:readline/promises';
import { ConfigError, loadDotEnv, readDiscordAuditEnv } from '../src/config/env.js';
import { explainError, NotInGuildError, withGuild } from '../src/discord/connect.js';
import { applyRenames, buildEmojiRenames, renderRenames } from '../src/discord/setup/emojis.js';
import { takeGuildSnapshot } from '../src/discord/structure/snapshot.js';

const apply = process.argv.includes('--apply');

async function main(): Promise<void> {
  loadDotEnv();
  const env = readDiscordAuditEnv();

  await withGuild(env.token, env.guildId, async (guild) => {
    console.log(`Serveur : ${guild.name}\n`);
    const renames = buildEmojiRenames(await takeGuildSnapshot(guild));
    console.log(renderRenames(renames));
    console.log('');
    if (renames.length === 0) return;

    if (!apply) {
      console.log('🔎 SIMULATION : rien n\'a été modifié sur votre serveur.');
      console.log('   Pour renommer pour de vrai : npm run discord:emojis');
      return;
    }

    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question('Tapez OUI (en majuscules) pour renommer ces salons : ');
    rl.close();
    if (answer.trim() !== 'OUI') {
      console.log('Annulé : rien n\'a été modifié.');
      return;
    }

    console.log('\nRenommage en cours…');
    await applyRenames(guild, renames, (line) => console.log(line));
    console.log('\n✅ Terminé. Les salons ont leur émoji.');
  });
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError || error instanceof NotInGuildError) {
    console.error(error.message);
  } else {
    console.error('❌ Échec :', explainError(error));
    if (apply) console.error('Les salons déjà renommés le restent. Relancez la commande pour reprendre.');
  }
  process.exitCode = 1;
});
