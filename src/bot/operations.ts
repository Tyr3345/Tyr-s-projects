import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
  type ButtonInteraction,
  type ChatInputApplicationCommandData,
  type ChatInputCommandInteraction,
  type GuildMember,
  type Message,
  type ModalSubmitInteraction,
  type TextChannel,
  type UserSelectMenuInteraction,
} from 'discord.js';
import { formatDate, voice } from '../galoob/voice.js';
import type { Operation, OperationAttendance, PresenceAnswer } from '../generated/prisma/client.js';
import { parseOperationDate } from '../modules/operations/dates.js';
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH, MENU_SIZE, type Responses } from '../modules/operations/service.js';
import { hasAnyRole, OPERATION_STAFF, OPERATION_VOTERS, type BotContext } from './context.js';

const V = voice.operations;
export const OPERATION_COMMAND = 'operation';
const P = 'galoob:op:';
export const OPERATION_PREFIX = P;

const ID = {
  createModal: `${P}creer`,
  publish: `${P}publier:`,
  discard: `${P}abandon:`,
  vote: `${P}vote:`,
  reschedule: `${P}reporter:`,
  rescheduleModal: `${P}reporter-modal:`,
  cancel: `${P}annuler:`,
  cancelOk: `${P}annuler-ok:`,
  select: `${P}sel:`,
  validate: `${P}valider:`,
  retry: `${P}renvoyer:`,
  retryOk: `${P}renvoyer-ok:`,
} as const;
const INPUT = { title: 'titre', date: 'date', description: 'description' } as const;

const COLOR_OPEN = 0x2f6f4e;
const COLOR_CLOSED = 0x4a5a78;
const COLOR_CANCELLED = 0x7a3b3b;
const ANSWERS: readonly PresenceAnswer[] = ['PRESENT', 'INCERTAIN', 'ABSENT'];

/** Définition de la commande /operation (enregistrée sur le serveur au démarrage de Galoob). */
export const operationCommand: ChatInputApplicationCommandData = { name: OPERATION_COMMAND, description: V.commandDescription };

/** Enregistre ou met à jour la commande /operation sur le serveur, sans toucher aux autres commandes. */
export async function registerOperationCommand(ctx: BotContext): Promise<void> {
  const existing = (await ctx.guild.commands.fetch()).find((c) => c.name === OPERATION_COMMAND);
  if (existing) await existing.edit(operationCommand);
  else await ctx.guild.commands.create(operationCommand);
}

// ---------------------------------------------------------------------------------------------------------
// Affichage
// ---------------------------------------------------------------------------------------------------------

/** Horodatage Discord : chacun voit l'heure dans son propre fuseau. */
const when = (d: Date, style: 'F' | 'R') => `<t:${Math.floor(d.getTime() / 1000)}:${style}>`;

/** Liste de mentions tenant dans un champ d'embed (1024 caractères). */
export function mentionList(ids: readonly string[], max = 1024): string {
  if (ids.length === 0) return V.nobody;
  const out: string[] = [];
  let length = 0;
  for (const [i, id] of ids.entries()) {
    const mention = `<@${id}>`;
    const suffix = V.more(ids.length - i);
    if (length + mention.length + 1 + suffix.length > max) {
      out.push(suffix);
      break;
    }
    out.push(mention);
    length += mention.length + 1;
  }
  return out.join(' ');
}

function announceEmbed(op: Operation, r: Responses): EmbedBuilder {
  const cancelled = op.status === 'ANNULEE';
  const e = new EmbedBuilder()
    .setColor(cancelled ? COLOR_CANCELLED : op.status === 'OUVERTE' ? COLOR_OPEN : COLOR_CLOSED)
    .setTitle((cancelled ? V.cancelledTitle : V.announceTitle)(op.title))
    .addFields(
      { name: V.fieldWhen, value: `${when(op.startsAt, 'F')} (${when(op.startsAt, 'R')})` },
      { name: V.fieldPresent(r.PRESENT.length), value: mentionList(r.PRESENT), inline: true },
      { name: V.fieldUncertain(r.INCERTAIN.length), value: mentionList(r.INCERTAIN), inline: true },
      { name: V.fieldAbsent(r.ABSENT.length), value: mentionList(r.ABSENT), inline: true },
    )
    .setFooter({ text: cancelled ? V.footerCancelled : op.status === 'OUVERTE' ? V.footerOpen : V.footerClosed });
  if (op.description) e.setDescription(op.description);
  return e;
}

function voteRow(op: Operation): ActionRowBuilder<ButtonBuilder> {
  const disabled = op.status !== 'OUVERTE';
  const button = (answer: PresenceAnswer, label: string, style: ButtonStyle) =>
    new ButtonBuilder().setCustomId(`${ID.vote}${op.id}:${answer}`).setLabel(label).setStyle(style).setDisabled(disabled);
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    button('PRESENT', V.present, ButtonStyle.Success),
    button('INCERTAIN', V.uncertain, ButtonStyle.Secondary),
    button('ABSENT', V.absent, ButtonStyle.Danger),
  );
}

function announcePayload(op: Operation, r: Responses) {
  return { embeds: [announceEmbed(op, r)], components: op.status === 'ANNULEE' ? [] : [voteRow(op)], allowedMentions: { parse: [] as never[] } };
}

/** Fiche de suivi dans le salon du staff : gestion pendant l'annonce, puis validation des présences. */
async function staffPayload(ctx: BotContext, op: Operation) {
  const r = await ctx.operations.responses(op.id);
  const e = new EmbedBuilder()
    .setColor(op.status === 'ANNULEE' ? COLOR_CANCELLED : op.status === 'OUVERTE' ? COLOR_OPEN : COLOR_CLOSED)
    .addFields({ name: V.fieldWhen, value: `${when(op.startsAt, 'F')} (${when(op.startsAt, 'R')})` });
  const components: (ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<UserSelectMenuBuilder>)[] = [];
  const link = op.announceMessageId && ctx.channels.operations ? messageLink(ctx.channels.operations, op.announceMessageId) : null;

  if (op.status !== 'TERMINEE') {
    e.setTitle((op.status === 'ANNULEE' ? V.cancelledTitle : V.staffTitle)(op.title))
      .setDescription([op.status === 'OUVERTE' ? V.staffOpen : V.footerCancelled, link ?? ''].filter(Boolean).join('\n'))
      .addFields(
        { name: V.fieldPresent(r.PRESENT.length), value: String(r.PRESENT.length), inline: true },
        { name: V.fieldUncertain(r.INCERTAIN.length), value: String(r.INCERTAIN.length), inline: true },
        { name: V.fieldAbsent(r.ABSENT.length), value: String(r.ABSENT.length), inline: true },
      );
    if (op.status === 'OUVERTE') {
      components.push(
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`${ID.reschedule}${op.id}`).setLabel(V.reschedule).setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`${ID.cancel}${op.id}`).setLabel(V.cancel).setStyle(ButtonStyle.Danger),
        ),
      );
    }
    return { embeds: [e], components, allowedMentions: { parse: [] as never[] } };
  }

  // Validation des présences
  const attendances = await ctx.operations.attendances(op.id);
  e.setTitle(V.validationTitle(op.title)).setDescription([V.validationHelp, link ?? ''].filter(Boolean).join('\n\n'));
  e.addFields({ name: V.fieldValidated(attendances.length), value: attendanceList(attendances) });
  if (!ctx.site && attendances.length > 0) e.addFields({ name: '\u200b', value: V.siteNotConfigured });

  const draft = await ctx.operations.draft(op.id);
  draft.forEach((ids, i) => {
    const menu = new UserSelectMenuBuilder()
      .setCustomId(`${ID.select}${op.id}:${i}`)
      .setPlaceholder(V.selectPlaceholder(i + 1))
      .setMinValues(0)
      .setMaxValues(MENU_SIZE);
    if (ids.length > 0) menu.setDefaultUsers(ids);
    components.push(new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(menu));
  });
  const buttons = [new ButtonBuilder().setCustomId(`${ID.validate}${op.id}`).setLabel(V.validate).setStyle(ButtonStyle.Success)];
  if (attendances.some((a) => a.siteStatus === 'AUCUN_COMPTE')) {
    buttons.push(new ButtonBuilder().setCustomId(`${ID.retry}${op.id}:AUCUN_COMPTE`).setLabel(V.retryNoAccount).setStyle(ButtonStyle.Secondary));
  }
  if (attendances.some((a) => a.siteStatus === 'A_VERIFIER')) {
    buttons.push(new ButtonBuilder().setCustomId(`${ID.retry}${op.id}:A_VERIFIER`).setLabel(V.retryToCheck).setStyle(ButtonStyle.Secondary));
  }
  components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons));
  return { embeds: [e], components, allowedMentions: { parse: [] as never[] } };
}

export function attendanceList(list: readonly OperationAttendance[], max = 1024): string {
  if (list.length === 0) return V.nobody;
  const lines: string[] = [];
  let length = 0;
  for (const [i, a] of list.entries()) {
    const line = `<@${a.discordId}> — ${V.siteStatus[a.siteStatus] ?? a.siteStatus}`;
    const suffix = V.more(list.length - i);
    if (length + line.length + 1 + suffix.length > max) {
      lines.push(suffix);
      break;
    }
    lines.push(line);
    length += line.length + 1;
  }
  return lines.join('\n');
}

function messageLink(channel: TextChannel, messageId: string): string {
  return `https://discord.com/channels/${channel.guildId}/${channel.id}/${messageId}`;
}

async function fetchMessage(channel: TextChannel | null, id: string | null): Promise<Message | null> {
  if (!channel || !id) return null;
  return channel.messages.fetch(id).catch(() => null);
}

/** Met à jour l'annonce et la fiche staff d'après la base. N'échoue jamais. */
export async function refreshOperation(ctx: BotContext, operationId: string): Promise<void> {
  const op = await ctx.operations.get(operationId);
  if (!op) return;
  const announce = await fetchMessage(ctx.channels.operations, op.announceMessageId);
  if (announce) await announce.edit(announcePayload(op, await ctx.operations.responses(op.id))).catch(warn('annonce'));
  const staff = await fetchMessage(ctx.channels.staff, op.staffMessageId);
  if (staff) await staff.edit(await staffPayload(ctx, op)).catch(warn('fiche staff'));
}

// ---------------------------------------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------------------------------------

function isOperationStaff(ctx: BotContext, member: GuildMember): boolean {
  return member.id === ctx.guild.ownerId || hasAnyRole(member.roles.cache.map((r) => r.name), OPERATION_STAFF);
}

function canVote(ctx: BotContext, member: GuildMember): boolean {
  return member.id === ctx.guild.ownerId || hasAnyRole(member.roles.cache.map((r) => r.name), OPERATION_VOTERS);
}

async function deny(i: ButtonInteraction | ModalSubmitInteraction | ChatInputCommandInteraction | UserSelectMenuInteraction, content: string = voice.denied) {
  await i.reply({ content, flags: MessageFlags.Ephemeral });
}

// ---------------------------------------------------------------------------------------------------------
// Création et publication
// ---------------------------------------------------------------------------------------------------------

function dateInput(label: string): TextInputBuilder {
  return new TextInputBuilder().setCustomId(INPUT.date).setLabel(label).setPlaceholder(V.fieldDatePlaceholder).setStyle(TextInputStyle.Short).setMaxLength(30).setRequired(true);
}

export async function onOperationCommand(ctx: BotContext, interaction: ChatInputCommandInteraction, member: GuildMember): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  const modal = new ModalBuilder()
    .setCustomId(ID.createModal)
    .setTitle(V.modalTitle)
    .addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder().setCustomId(INPUT.title).setLabel(V.fieldTitle).setStyle(TextInputStyle.Short).setMaxLength(MAX_TITLE_LENGTH).setRequired(true),
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(dateInput(V.fieldDate)),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId(INPUT.description)
          .setLabel(V.fieldDescription)
          .setStyle(TextInputStyle.Paragraph)
          .setMaxLength(MAX_DESCRIPTION_LENGTH)
          .setRequired(false),
      ),
    );
  await interaction.showModal(modal);
}

async function onCreateModal(ctx: BotContext, interaction: ModalSubmitInteraction, member: GuildMember): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  const typed = interaction.fields.getTextInputValue(INPUT.date);
  const parsed = parseOperationDate(typed, new Date());
  if (!parsed.ok) return deny(interaction, V.dateErrors[parsed.reason](typed.slice(0, 30)));
  const op = await ctx.operations.createDraft({
    title: interaction.fields.getTextInputValue(INPUT.title),
    description: interaction.fields.getTextInputValue(INPUT.description) ?? '',
    startsAt: parsed.date,
    createdByDiscordId: member.id,
  });
  if (!op) return deny(interaction, V.titleMissing);
  await interaction.reply({
    content: V.previewIntro,
    embeds: [announceEmbed(op, { PRESENT: [], INCERTAIN: [], ABSENT: [] })],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`${ID.publish}${op.id}`).setLabel(V.publish).setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`${ID.discard}${op.id}`).setLabel(V.discard).setStyle(ButtonStyle.Secondary),
      ),
    ],
    flags: MessageFlags.Ephemeral,
    allowedMentions: { parse: [] },
  });
}

async function onPublish(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember, id: string): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  const { operations: opsChannel, staff: staffChannel } = ctx.channels;
  if (!opsChannel || !staffChannel) return deny(interaction, V.channelsMissing);
  await interaction.deferUpdate();
  if (!(await ctx.operations.publish(id, member.id, new Date()))) {
    await interaction.editReply({ content: V.alreadyPublished, embeds: [], components: [] });
    return;
  }
  const op = (await ctx.operations.get(id))!;
  let announce: Message;
  try {
    announce = await opsChannel.send(announcePayload(op, { PRESENT: [], INCERTAIN: [], ABSENT: [] }));
  } catch (error) {
    await ctx.operations.unpublish(id);
    throw error;
  }
  await ctx.operations.setMessages(id, { announceMessageId: announce.id });
  const staffMessage = await staffChannel.send(await staffPayload(ctx, { ...op, announceMessageId: announce.id }));
  await ctx.operations.setMessages(id, { staffMessageId: staffMessage.id });
  await interaction.editReply({ content: V.published(messageLink(opsChannel, announce.id)), embeds: [], components: [] });
}

async function onDiscard(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember, id: string): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  await ctx.operations.discardDraft(id);
  await interaction.update({ content: V.discarded, embeds: [], components: [] });
}

// ---------------------------------------------------------------------------------------------------------
// Réponses des membres
// ---------------------------------------------------------------------------------------------------------

async function onVote(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember, rest: string): Promise<void> {
  const [id, answer] = rest.split(':') as [string, string | undefined];
  if (!answer || !ANSWERS.includes(answer as PresenceAnswer)) return;
  if (!canVote(ctx, member)) return deny(interaction, V.membersOnly);
  const result = await ctx.operations.respond(id, member.id, answer as PresenceAnswer, new Date());
  const content = result === 'ok' ? V.answered[answer as PresenceAnswer] : result === 'fermee' ? V.closed : V.notFound;
  await interaction.reply({ content, flags: MessageFlags.Ephemeral });
  if (result === 'ok') await refreshOperation(ctx, id);
}

// ---------------------------------------------------------------------------------------------------------
// Report et annulation
// ---------------------------------------------------------------------------------------------------------

async function onRescheduleButton(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember, id: string): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  const modal = new ModalBuilder()
    .setCustomId(`${ID.rescheduleModal}${id}`)
    .setTitle(V.rescheduleModalTitle)
    .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(dateInput(V.fieldDate)));
  await interaction.showModal(modal);
}

async function onRescheduleModal(ctx: BotContext, interaction: ModalSubmitInteraction, member: GuildMember, id: string): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  const typed = interaction.fields.getTextInputValue(INPUT.date);
  const parsed = parseOperationDate(typed, new Date());
  if (!parsed.ok) return deny(interaction, V.dateErrors[parsed.reason](typed.slice(0, 30)));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const op = await ctx.operations.reschedule(id, parsed.date, member.id, new Date());
  if (!op) {
    await interaction.editReply({ content: V.notOpen });
    return;
  }
  await refreshOperation(ctx, id);
  const link = ctx.channels.operations && op.announceMessageId ? messageLink(ctx.channels.operations, op.announceMessageId) : '';
  await notifyResponders(ctx, op.id, ['PRESENT', 'INCERTAIN', 'ABSENT'], V.rescheduledDm(op.title, when(op.startsAt, 'F'), link));
  await interaction.editReply({ content: V.rescheduledDone(formatDate(op.startsAt)) });
}

async function onCancelButton(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember, id: string): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  await interaction.reply({
    content: V.cancelQuestion,
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`${ID.cancelOk}${id}`).setLabel(V.cancelConfirm).setStyle(ButtonStyle.Danger),
      ),
    ],
    flags: MessageFlags.Ephemeral,
  });
}

async function onCancelConfirm(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember, id: string): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  await interaction.deferUpdate();
  const op = await ctx.operations.cancel(id, member.id);
  if (!op) {
    await interaction.editReply({ content: V.notOpen, components: [] });
    return;
  }
  await refreshOperation(ctx, id);
  await notifyResponders(ctx, op.id, ['PRESENT', 'INCERTAIN', 'ABSENT'], V.cancelledDm(op.title, formatDate(op.startsAt)));
  await interaction.editReply({ content: V.cancelledDone, components: [] });
}

// ---------------------------------------------------------------------------------------------------------
// Validation des présences
// ---------------------------------------------------------------------------------------------------------

async function onSelect(ctx: BotContext, interaction: UserSelectMenuInteraction, member: GuildMember, rest: string): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  const [id, index] = rest.split(':') as [string, string | undefined];
  const ids = interaction.users.filter((u) => !u.bot).map((u) => u.id);
  const saved = await ctx.operations.setDraftMenu(id, Number(index), ids);
  if (!saved) return deny(interaction, V.notFound);
  await interaction.deferUpdate();
}

async function onValidate(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember, id: string): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const result = await ctx.operations.validate(id, member.id);
  if (!result) {
    await interaction.editReply({ content: V.notFound });
    return;
  }
  await refreshOperation(ctx, id);
  await interaction.editReply({
    content: result.added.length === 0 && result.notRemoved.length === 0 ? V.nothingToValidate : V.validated(result.added.length, result.notRemoved.length),
  });
  // Envoi immédiat au site, sans attendre le prochain passage automatique.
  if (result.added.length > 0) void sendPendingPresences(ctx).catch(warn('envoi au site'));
}

async function onRetry(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember, rest: string, confirmed: boolean): Promise<void> {
  if (!isOperationStaff(ctx, member)) return deny(interaction);
  const [id, from] = rest.split(':') as [string, string | undefined];
  if (from !== 'AUCUN_COMPTE' && from !== 'A_VERIFIER') return;
  if (from === 'A_VERIFIER' && !confirmed) {
    await interaction.reply({
      content: V.retryToCheckWarning,
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`${ID.retryOk}${id}:${from}`).setLabel(V.retryConfirm).setStyle(ButtonStyle.Danger),
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const count = await ctx.operations.requeue(id, from, member.id);
  if (confirmed) await interaction.update({ content: V.requeued(count), components: [] });
  else await interaction.reply({ content: V.requeued(count), flags: MessageFlags.Ephemeral });
  await refreshOperation(ctx, id);
  if (count > 0) void sendPendingPresences(ctx).catch(warn('envoi au site'));
}

// ---------------------------------------------------------------------------------------------------------
// Aiguillage
// ---------------------------------------------------------------------------------------------------------

export async function routeOperationInteraction(
  ctx: BotContext,
  interaction: ButtonInteraction | ModalSubmitInteraction | UserSelectMenuInteraction,
  member: GuildMember,
): Promise<void> {
  const id = interaction.customId;
  const after = (prefix: string) => id.slice(prefix.length);
  if (interaction.isModalSubmit()) {
    if (id === ID.createModal) return onCreateModal(ctx, interaction, member);
    if (id.startsWith(ID.rescheduleModal)) return onRescheduleModal(ctx, interaction, member, after(ID.rescheduleModal));
    return;
  }
  if (interaction.isUserSelectMenu()) {
    if (id.startsWith(ID.select)) return onSelect(ctx, interaction, member, after(ID.select));
    return;
  }
  if (id.startsWith(ID.publish)) return onPublish(ctx, interaction, member, after(ID.publish));
  if (id.startsWith(ID.discard)) return onDiscard(ctx, interaction, member, after(ID.discard));
  if (id.startsWith(ID.vote)) return onVote(ctx, interaction, member, after(ID.vote));
  if (id.startsWith(ID.rescheduleModal)) return;
  if (id.startsWith(ID.reschedule)) return onRescheduleButton(ctx, interaction, member, after(ID.reschedule));
  if (id.startsWith(ID.cancelOk)) return onCancelConfirm(ctx, interaction, member, after(ID.cancelOk));
  if (id.startsWith(ID.cancel)) return onCancelButton(ctx, interaction, member, after(ID.cancel));
  if (id.startsWith(ID.validate)) return onValidate(ctx, interaction, member, after(ID.validate));
  if (id.startsWith(ID.retryOk)) return onRetry(ctx, interaction, member, after(ID.retryOk), true);
  if (id.startsWith(ID.retry)) return onRetry(ctx, interaction, member, after(ID.retry), false);
}

// ---------------------------------------------------------------------------------------------------------
// Tâches automatiques (toutes les minutes, et au démarrage pour rattraper une absence de Galoob)
// ---------------------------------------------------------------------------------------------------------

/** Messages privés envoyés un par un (une seconde d'écart). Les messages privés fermés sont ignorés. */
async function notifyResponders(ctx: BotContext, operationId: string, answers: readonly PresenceAnswer[], content: string): Promise<{ sent: number; failed: number }> {
  const r = await ctx.operations.responses(operationId);
  const ids = answers.flatMap((a) => r[a]);
  let sent = 0;
  let failed = 0;
  for (const id of ids) {
    try {
      const member = await ctx.guild.members.fetch(id);
      await member.send({ content, allowedMentions: { parse: [] } });
      sent++;
    } catch {
      failed++;
    }
    await sleep(1000);
  }
  if (ids.length > 0) console.log(`Opération : ${sent} message(s) privé(s) envoyé(s), ${failed} impossible(s) (messages privés fermés ou membre parti).`);
  return { sent, failed };
}

export async function runOperationTasks(ctx: BotContext): Promise<void> {
  const now = new Date();
  for (const op of await ctx.operations.findReminderDue(now)) {
    if (!(await ctx.operations.claimReminder(op.id, now))) continue;
    const link = ctx.channels.operations && op.announceMessageId ? messageLink(ctx.channels.operations, op.announceMessageId) : '';
    await notifyResponders(ctx, op.id, ['PRESENT', 'INCERTAIN'], V.reminder(op.title, when(op.startsAt, 'R'), link));
  }
  for (const op of await ctx.operations.findToClose(now)) {
    if (await ctx.operations.close(op.id, now)) await refreshOperation(ctx, op.id);
  }
  await sendPendingPresences(ctx);
}

let sending = false;
/** Après un échec (site injoignable), on attend avant de réessayer, pour ne pas insister chaque minute. */
const RETRY_DELAY_MS = 5 * 60 * 1000;
let retryAfter = 0;

/** Envoie au site les présences validées en attente. Une seule boucle d'envoi à la fois. */
export async function sendPendingPresences(ctx: BotContext): Promise<void> {
  if (!ctx.site || sending || Date.now() < retryAfter) return;
  sending = true;
  const touched = new Set<string>();
  try {
    for (;;) {
      const batch = await ctx.operations.pendingSite(20);
      if (batch.length === 0) break;
      let progressed = false;
      for (const att of batch) {
        if (!(await ctx.operations.claimForSending(att.id))) continue;
        const result = await ctx.site.recordPresence(att.discordId);
        const status = await ctx.operations.recordSiteResult(att.id, result, new Date());
        touched.add(att.operationId);
        if (status === 'EN_ATTENTE') {
          // Site injoignable ou accès refusé : inutile d'insister, nouvel essai au prochain passage.
          console.warn(`Site : présence non envoyée (${result.kind === 'a_reessayer' ? result.error : ''}). Nouvel essai dans 5 minutes.`);
          retryAfter = Date.now() + RETRY_DELAY_MS;
          return;
        }
        progressed = true;
        await sleep(500);
      }
      if (!progressed) break;
    }
  } finally {
    sending = false;
    for (const id of touched) await refreshOperation(ctx, id);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function warn(where: string) {
  return (error: unknown) => console.error(`Erreur (${where}) :`, error instanceof Error ? error.message : error);
}
