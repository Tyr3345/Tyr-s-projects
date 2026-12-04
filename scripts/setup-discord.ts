/**
 * Construction du serveur Discord selon la structure cible.
 *
 *   npm run discord:simuler     → affiche ce qui serait créé, NE MODIFIE RIEN (par défaut)
 *   npm run discord:construire  → affiche le plan, demande de taper OUI, puis crée
 *
 * Uniquement des créations : rien n'est supprimé, renommé, déplacé ni modifié.
 * Relançable sans risque : ce qui existe déjà est reconnu et réutilisé.
 */
import { createInterface } from 'node:readline/promises';
import { ConfigError, loadDotEnv, readDiscordAuditEnv } from '../src/config/env.js';
import { explainError, NotInGuildError, withGuild } from '../src/discord/connect.js';
import { applyPlan } from '../src/discord/setup/apply.js';
import { buildSetupPlan, fullSetupPermissions, inviteUrl } from '../src/discord/setup/plan.js';
import { permissionNames, renderAfterSteps, renderPlan } from '../src/discord/setup/render.js';
import { auditGuild } from '../src/discord/structure/compare.js';
import { takeGuildSnapshot } from '../src/discord/structure/snapshot.js';

const apply = process.argv.includes('--apply');

async function main(): Promise<void> {
  loadDotEnv();
  const env = readDiscordAuditEnv();

  await withGuild(env.token, env.guildId, async (guild) => {
    console.log(`Serveur : ${guild.name}\n`);
    const plan = buildSetupPlan(await takeGuildSnapshot(guild));
    console.log(renderPlan(plan));
    console.log('');

    if (plan.actions.length === 0) return;

    const me = await guild.members.fetchMe();
    const missing = plan.requiredPermissions & ~me.permissions.bitfield;
    if (missing !== 0n && !me.permissions.has('Administrator')) {
      console.log('⛔ Le bot n\'a pas toutes les permissions nécessaires :');
      console.log(`   ${permissionNames(missing).join(', ')}`);
      console.log('   Réinvitez-le avec ce lien (cela met à jour ses permissions) :');
      console.log(`\n   ${inviteUrl(guild.client.user.id, fullSetupPermissions())}\n`);
      process.exitCode = 1;
      return;
    }

    if (!apply) {
      console.log('🔎 SIMULATION : rien n\'a été modifié sur votre serveur.');
      console.log('   Pour construire pour de vrai : npm run discord:construire');
      return;
    }

    if (!process.argv.includes('--yes')) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question('Tapez OUI (en majuscules) pour lancer la construction : ');
      rl.close();
      if (answer.trim() !== 'OUI') {
        console.log('Annulé : rien n\'a été modifié.');
        return;
      }
    }

    console.log('\nConstruction en cours…');
    await applyPlan(guild, plan, (line) => console.log(line));

    const after = auditGuild(await takeGuildSnapshot(guild));
    // Le rôle du bot reste au-dessus du staff tant qu'il n'a pas été descendu à la main (étape 1 ci-dessous).
    const critical = after.findings.filter((f) => f.severity === 'critique' && f.code !== 'bot.above_staff');
    console.log(`\n✅ Construction terminée. Vérification : ${critical.length} problème(s) critique(s).`);
    for (const f of critical) console.log(`   🔴 ${f.message}`);
    console.log(`\n${renderAfterSteps()}`);
  });
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError || error instanceof NotInGuildError) {
    console.error(error.message);
  } else {
    console.error('❌ Échec :', explainError(error));
    if (apply) console.error('Ce qui a déjà été créé est conservé. Relancez la commande pour reprendre.');
  }
  process.exitCode = 1;
});
