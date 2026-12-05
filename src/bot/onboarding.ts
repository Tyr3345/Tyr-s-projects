import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  type ButtonInteraction,
  type GuildMember,
  type InteractionReplyOptions,
  type PartialGuildMember,
  type Role,
} from 'discord.js';
import { expression } from '../galoob/expressions.js';
import { formatDate, STEP_LABELS, voice, type Expression } from '../galoob/voice.js';
import type { BotContext } from './context.js';
import { canAttach, logRh } from './logs.js';

export const IDS = {
  player: 'galoob:joueur',
  visitor: 'galoob:visiteur',
  acceptRules: 'galoob:reglement:accepter',
} as const;

const PANEL_SETTING = 'welcomePanelMessageId';
const COLOR = 0x0a0a0a;
const REASON = 'Galoob — parcours d\'accueil';

function embed(text: string, face: Expression | null, title?: string): { embed: EmbedBuilder; files: NonNullable<InteractionReplyOptions['files']> } {
  const e = new EmbedBuilder().setColor(COLOR).setDescription(text);
  if (title) e.setTitle(title);
  const img = face ? expression(face) : null;
  if (img) e.setThumbnail(img.url);
  return { embed: e, files: img ? [img.file] : [] };
}

function choiceButtons(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(IDS.player).setLabel(voice.panel.yes).setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(IDS.visitor).setLabel(voice.panel.no).setStyle(ButtonStyle.Secondary),
  );
}

/** Publie le message d'accueil permanent dans #bienvenue, s'il n'existe pas déjà. */
export async function ensureWelcomePanel(ctx: BotContext): Promise<void> {
  const channel = ctx.channels.welcome;
  if (!channel) return;
  const saved = await ctx.db.botSetting.findUnique({ where: { key: PANEL_SETTING } });
  if (saved) {
    const existing = await channel.messages.fetch(saved.value).catch(() => null);
    if (existing) return;
  }
  const withImage = canAttach(channel);
  const { embed: e, files } = embed(voice.panel.description, withImage ? 'content' : null, voice.panel.title);
  e.setFooter({ text: voice.panel.footer });
  const message = await channel.send({ embeds: [e], files, components: [choiceButtons()] });
  await ctx.db.botSetting.upsert({
    where: { key: PANEL_SETTING },
    create: { key: PANEL_SETTING, value: message.id },
    update: { value: message.id },
  });
  console.log('Message d\'accueil publié dans #bienvenue.');
}

/** Nouvel arrivant : enregistrement + petit message qui le mentionne dans #bienvenue. */
export async function onMemberJoin(ctx: BotContext, member: GuildMember): Promise<void> {
  if (member.user.bot) return;
  const { returning } = await ctx.onboarding.registerArrival({
    discordId: member.id,
    username: member.user.username,
    joinedAt: member.joinedAt ?? new Date(),
  });
  await logRh(ctx, voice.logs.arrival(`${member} (${member.user.username})`, returning));
  if (ctx.channels.welcome) {
    const ping = await ctx.channels.welcome.send({
      content: voice.arrivalPing(`${member}`),
      allowedMentions: { users: [member.id] },
    });
    await ctx.onboarding.setWelcomeMessage(member.id, ping.id);
  }
}

/** Supprime le message de bienvenue personnel une fois qu'il ne sert plus. */
export async function clearWelcomePing(ctx: BotContext, discordId: string): Promise<void> {
  const member = await ctx.onboarding.getMember(discordId);
  if (!member?.welcomeMessageId || !ctx.channels.welcome) return;
  await ctx.channels.welcome.messages.delete(member.welcomeMessageId).catch(() => undefined);
  await ctx.onboarding.setWelcomeMessage(discordId, null);
}

async function setRoles(member: GuildMember, add: Role | null, remove: Role | null): Promise<void> {
  if (remove && member.roles.cache.has(remove.id)) await member.roles.remove(remove, REASON);
  if (add && !member.roles.cache.has(add.id)) await member.roles.add(add, REASON);
}

async function ensureRecord(ctx: BotContext, member: GuildMember): Promise<void> {
  await ctx.onboarding.ensureMember({
    discordId: member.id,
    username: member.user.username,
    joinedAt: member.joinedAt ?? new Date(),
  });
}

async function replyEphemeral(
  interaction: ButtonInteraction,
  text: string,
  face: Expression,
  components: ActionRowBuilder<ButtonBuilder>[] = [],
): Promise<void> {
  const { embed: e, files } = embed(text, face);
  await interaction.editReply({ embeds: [e], files, components });
}

export async function onVisitorButton(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember): Promise<void> {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await ensureRecord(ctx, member);
  const result = await ctx.onboarding.chooseVisitor(member.id);
  if (result.status !== 'VISITEUR') {
    const text = result.status === 'MEMBRE' ? voice.player.alreadyMember : voice.visitor.alreadyPlayer;
    await replyEphemeral(interaction, text, 'malicieux');
    return;
  }
  await setRoles(member, ctx.roles.visitor, null);
  await clearWelcomePing(ctx, member.id);
  if (result.changed) await logRh(ctx, voice.logs.visitor(`${member} (${member.user.username})`));
  await replyEphemeral(interaction, voice.visitor.done, 'malicieux');
}

function rulesButtons(rulesUrl: string | null): ActionRowBuilder<ButtonBuilder> {
  const row = new ActionRowBuilder<ButtonBuilder>();
  if (rulesUrl) row.addComponents(new ButtonBuilder().setLabel(voice.player.readRules).setStyle(ButtonStyle.Link).setURL(rulesUrl));
  row.addComponents(new ButtonBuilder().setCustomId(IDS.acceptRules).setLabel(voice.player.accept).setStyle(ButtonStyle.Primary));
  return row;
}

export async function onPlayerButton(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember): Promise<void> {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await ensureRecord(ctx, member);
  const before = await ctx.onboarding.getMember(member.id);
  const result = await ctx.onboarding.choosePlayer(member.id, ctx.env.rulesVersion);
  if (result.status === 'MEMBRE') {
    await replyEphemeral(interaction, voice.player.alreadyMember, 'malicieux');
    return;
  }
  await setRoles(member, ctx.roles.candidate, ctx.roles.visitor);
  await clearWelcomePing(ctx, member.id);
  if (before?.status !== 'CANDIDAT') await logRh(ctx, voice.logs.candidate(`${member} (${member.user.username})`));

  if (result.step === 'REGLEMENT') {
    const text = ctx.env.rulesUrl ? voice.player.rules : `${voice.player.rules}\n\n${voice.player.rulesNoUrl}`;
    await replyEphemeral(interaction, text, 'content', [rulesButtons(ctx.env.rulesUrl)]);
  } else {
    await replyEphemeral(interaction, voice.player.resume(STEP_LABELS[result.step] ?? result.step), 'neutre');
  }
}

export async function onAcceptRulesButton(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember): Promise<void> {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await ensureRecord(ctx, member);
  const result = await ctx.onboarding.acceptRules(member.id, ctx.env.rulesVersion);
  if (result === 'pas_candidat') {
    await replyEphemeral(interaction, voice.rules.notCandidate, 'perplexe');
    return;
  }
  if (result === 'deja_acceptee') {
    await replyEphemeral(interaction, voice.rules.alreadyAccepted, 'malicieux');
    return;
  }
  await logRh(ctx, voice.logs.rules(`${member} (${member.user.username})`, ctx.env.rulesVersion));
  await replyEphemeral(interaction, voice.rules.accepted(ctx.env.rulesVersion, formatDate(new Date())), 'satisfait');
}

export type AnyMember = GuildMember | PartialGuildMember;
