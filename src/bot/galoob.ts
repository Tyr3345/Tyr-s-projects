import { Client, Events, GatewayIntentBits, MessageFlags, Partials, type GuildMember, type Interaction } from 'discord.js';
import type { BotEnv } from '../config/env.js';
import { createDb } from '../db/client.js';
import { fullSetupPermissions, inviteUrl } from '../discord/setup/plan.js';
import { normalizeName } from '../discord/structure/target.js';
import { voice } from '../galoob/voice.js';
import { DepartureService } from '../modules/departures/service.js';
import { OnboardingService, statusFromRoles } from '../modules/onboarding/service.js';
import { OperationService } from '../modules/operations/service.js';
import { SiteClient } from '../site/client.js';
import { resolveResources, type BotContext } from './context.js';
import { announceDeparture, DEPARTURE_IDS, onMemberLeave, onReasonButton, onReasonModal } from './departures.js';
import { logRh } from './logs.js';
import { OPERATION_COMMAND, OPERATION_PREFIX, onOperationCommand, registerOperationCommand, routeOperationInteraction, runOperationTasks } from './operations.js';
import { ensureWelcomePanel, IDS, onAcceptRulesButton, onMemberJoin, onPlayerButton, onVisitorButton } from './onboarding.js';

/**
 * Démarre Galoob en mode permanent. Il reste en ligne jusqu'à l'arrêt du programme (Ctrl+C).
 * Intents : Guilds + GuildMembers (« Server Members Intent », à activer dans le Developer Portal).
 * Pas d'accès au contenu des messages.
 */
export async function startGaloob(env: BotEnv): Promise<{ stop: () => Promise<void> }> {
  const db = createDb(env.databaseUrl);
  await db.$queryRaw`SELECT 1`.catch(async (error: unknown) => {
    await db.$disconnect().catch(() => undefined);
    const detail = error instanceof Error ? (error.message.split('\n')[0] || (error as { code?: string }).code || error.name) : '';
    throw new Error(
      'Base de données injoignable : vérifiez DATABASE_URL dans .env (adresse copiée en entier depuis Neon) et votre connexion internet.' +
        (detail ? ` [${detail}]` : ''),
    );
  });
  console.log('Base de données : connectée.');

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
    partials: [Partials.GuildMember],
  });

  let ctx: BotContext | null = null;
  let timer: NodeJS.Timeout | null = null;
  let tasksRunning = false;
  const tick = () => {
    if (!ctx || tasksRunning) return;
    tasksRunning = true;
    runOperationTasks(ctx)
      .catch((e: unknown) => report('tâches des opérations', e))
      .finally(() => {
        tasksRunning = false;
      });
  };

  client.once(Events.ClientReady, async (ready) => {
    try {
      console.log(`Connecté en tant que ${ready.user.tag}.`);
      const guild = await ready.guilds.fetch(env.guildId);
      const { channels, roles, missing } = await resolveResources(guild);
      if (missing.length > 0) {
        console.warn(`⚠️ Introuvable sur le serveur : ${missing.join(', ')}. Lancez « npm run discord:construire ».`);
      }
      ctx = {
        env,
        db,
        guild,
        onboarding: new OnboardingService(db),
        departures: new DepartureService(db),
        operations: new OperationService(db),
        site: env.siteApi ? new SiteClient(env.siteApi) : null,
        channels,
        roles,
      };
      await ensureWelcomePanel(ctx);
      await catchUp(ctx);
      await registerOperationCommand(ctx).then(
        () => console.log('Commande /operation disponible sur le serveur.'),
        (e: unknown) => {
          report('enregistrement de la commande /operation', e);
          console.warn(`   Réinvitez Galoob avec ce lien (il garde ses rôles), puis relancez-le :\n\n   ${inviteUrl(ready.user.id, fullSetupPermissions())}\n`);
        },
      );
      console.log(env.siteApi ? 'Liaison avec le site : configurée (non vérifiée tant qu\'aucune présence n\'est envoyée).' : 'Liaison avec le site : non configurée, les présences validées attendront.');
      tick();
      timer = setInterval(tick, 60_000);
      console.log('✅ Galoob est en ligne. Laissez cette fenêtre ouverte ; Ctrl+C pour l\'arrêter.');
    } catch (error) {
      console.error('Erreur au démarrage :', error instanceof Error ? error.message : error);
    }
  });

  client.on(Events.GuildMemberAdd, (member) => {
    if (!ctx || member.guild.id !== env.guildId) return;
    onMemberJoin(ctx, member).catch((e: unknown) => report('arrivée', e));
  });

  client.on(Events.GuildMemberRemove, (member) => {
    if (!ctx || member.guild.id !== env.guildId) return;
    onMemberLeave(ctx, member).catch((e: unknown) => report('départ', e));
  });

  client.on(Events.InteractionCreate, (interaction) => {
    if (!ctx) return;
    route(ctx, interaction).catch(async (e: unknown) => {
      report('interaction', e);
      if (interaction.isRepliable()) {
        const payload = { content: voice.error };
        if (interaction.deferred || interaction.replied) await interaction.editReply(payload).catch(() => undefined);
        else await interaction.reply({ ...payload, flags: MessageFlags.Ephemeral }).catch(() => undefined);
      }
    });
  });

  await client.login(env.token);

  return {
    stop: async () => {
      if (timer) clearInterval(timer);
      await client.destroy();
      await db.$disconnect();
    },
  };
}

async function route(ctx: BotContext, interaction: Interaction): Promise<void> {
  if (!interaction.inCachedGuild() || interaction.guildId !== ctx.env.guildId) return;
  const member: GuildMember = interaction.member;

  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === OPERATION_COMMAND) return onOperationCommand(ctx, interaction, member);
    return;
  }
  if ((interaction.isButton() || interaction.isModalSubmit() || interaction.isUserSelectMenu()) && interaction.customId.startsWith(OPERATION_PREFIX)) {
    return routeOperationInteraction(ctx, interaction, member);
  }

  if (interaction.isButton()) {
    const id = interaction.customId;
    if (id === IDS.player) return onPlayerButton(ctx, interaction, member);
    if (id === IDS.visitor) return onVisitorButton(ctx, interaction, member);
    if (id === IDS.acceptRules) return onAcceptRulesButton(ctx, interaction, member);
    if (id.startsWith(DEPARTURE_IDS.reasonButton)) return onReasonButton(ctx, interaction, member);
    return;
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith(DEPARTURE_IDS.reasonModal)) {
    return onReasonModal(ctx, interaction, member);
  }
}

/**
 * Rattrapage au démarrage (le bot a pu être éteint) :
 *  - membres présents mais inconnus de la base → enregistrés selon leurs rôles actuels, sans les relancer ;
 *  - membres que la base croit présents mais partis → départ signalé (date approximative).
 */
async function catchUp(ctx: BotContext): Promise<void> {
  const members = await ctx.guild.members.fetch();
  const humans = members.filter((m) => !m.user.bot);
  let imported = 0;
  for (const m of humans.values()) {
    const created = await ctx.onboarding.importExisting({
      discordId: m.id,
      username: m.user.username,
      joinedAt: m.joinedAt ?? new Date(),
      status: statusFromRoles(m.roles.cache.map((r) => r.name), normalizeName),
    });
    if (created) imported++;
  }
  if (imported > 0) {
    console.log(`${imported} membre(s) déjà présent(s) enregistré(s).`);
    await logRh(ctx, voice.logs.imported(imported));
  }

  const missing = await ctx.departures.findMissing(new Set(humans.keys()));
  for (const m of missing) {
    await announceDeparture(ctx, { discordId: m.discordId, username: m.username, roles: [], leftAt: new Date(), detectedOnStartup: true });
  }
  if (missing.length > 0) console.log(`${missing.length} départ(s) survenu(s) pendant l'absence de Galoob signalé(s).`);
}

function report(where: string, error: unknown): void {
  console.error(`Erreur (${where}) :`, error instanceof Error ? error.message : error);
}
