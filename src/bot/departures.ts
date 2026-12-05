import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type GuildMember,
  type ModalSubmitInteraction,
  type PartialGuildMember,
} from 'discord.js';
import { expression } from '../galoob/expressions.js';
import { formatDate, formatDuration, voice } from '../galoob/voice.js';
import { MAX_REASON_LENGTH } from '../modules/departures/service.js';
import { DEPARTURE_STAFF, hasAnyRole, type BotContext } from './context.js';
import { canAttach, logRh } from './logs.js';

export const DEPARTURE_IDS = {
  reasonButton: 'galoob:depart:motif:',
  reasonModal: 'galoob:depart:modal:',
  reasonInput: 'motif',
} as const;

const COLOR = 0x4a5a78;

interface DepartureView {
  departureId: string;
  discordId: string;
  username: string;
  joinedAt: Date | null;
  leftAt: Date;
  roles: readonly string[];
  detectedOnStartup: boolean;
  reason?: { text: string; byId: string; at: Date } | null;
  /** Lors d'une modification, réutilise l'image déjà présente sur le message. */
  thumbnailUrl?: string | null;
}

export function departureEmbed(d: DepartureView): EmbedBuilder {
  const e = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(voice.departure.title)
    .setDescription(
      d.detectedOnStartup ? `${voice.departure.description(d.username)}\n_${voice.departure.startupNote}_` : voice.departure.description(d.username),
    )
    .addFields(
      { name: voice.departure.fieldId, value: `\`${d.discordId}\``, inline: true },
      { name: voice.departure.fieldJoined, value: d.joinedAt ? formatDate(d.joinedAt) : '—', inline: true },
      { name: voice.departure.fieldDuration, value: d.joinedAt ? formatDuration(d.joinedAt, d.leftAt) : '—', inline: true },
      { name: voice.departure.fieldRoles, value: d.roles.length > 0 ? d.roles.join(', ') : '—' },
      {
        name: voice.departure.fieldReason,
        value: d.reason ? `${d.reason.text}\n_${voice.departure.reasonBy(`<@${d.reason.byId}>`, formatDate(d.reason.at))}_` : voice.departure.noReason,
      },
    )
    .setFooter({ text: voice.departure.footer })
    .setTimestamp(d.leftAt);
  if (d.thumbnailUrl) {
    e.setThumbnail(d.thumbnailUrl);
  } else if (d.thumbnailUrl === undefined) {
    const img = expression('triste');
    if (img) e.setThumbnail(img.url);
  }
  return e;
}

function reasonButton(departureId: string): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${DEPARTURE_IDS.reasonButton}${departureId}`)
      .setLabel(voice.departure.addReason)
      .setStyle(ButtonStyle.Secondary),
  );
}

/** Départ détecté : enregistrement + message dans #départs (staff uniquement). */
export async function announceDeparture(
  ctx: BotContext,
  input: { discordId: string; username: string; roles: readonly string[]; leftAt: Date; detectedOnStartup?: boolean },
): Promise<void> {
  const { departure, joinedAt } = await ctx.departures.registerDeparture(input);
  await logRh(ctx, voice.logs.departure(`<@${input.discordId}> (${input.username})`));
  if (!ctx.channels.departures) return;
  const img = canAttach(ctx.channels.departures) ? expression('triste') : null;
  const message = await ctx.channels.departures.send({
    embeds: [
      departureEmbed({
        departureId: departure.id,
        discordId: input.discordId,
        username: input.username,
        joinedAt,
        leftAt: input.leftAt,
        roles: input.roles,
        detectedOnStartup: departure.detectedOnStartup,
        ...(img ? {} : { thumbnailUrl: null }),
      }),
    ],
    files: img ? [img.file] : [],
    components: [reasonButton(departure.id)],
    allowedMentions: { parse: [] },
  });
  await ctx.departures.setMessageId(departure.id, message.id);
}

export async function onMemberLeave(ctx: BotContext, member: GuildMember | PartialGuildMember): Promise<void> {
  if (member.user?.bot) return;
  const roles = member.partial
    ? []
    : member.roles.cache.filter((r) => r.id !== member.guild.id).map((r) => r.name);
  const stored = await ctx.onboarding.getMember(member.id);
  if (stored?.welcomeMessageId && ctx.channels.welcome) {
    await ctx.channels.welcome.messages.delete(stored.welcomeMessageId).catch(() => undefined);
  }
  await announceDeparture(ctx, {
    discordId: member.id,
    username: member.user?.username ?? stored?.username ?? 'inconnu',
    roles,
    leftAt: new Date(),
  });
}

function isDepartureStaff(ctx: BotContext, member: GuildMember): boolean {
  if (member.id === ctx.guild.ownerId) return true;
  return hasAnyRole(member.roles.cache.map((r) => r.name), DEPARTURE_STAFF);
}

export async function onReasonButton(ctx: BotContext, interaction: ButtonInteraction, member: GuildMember): Promise<void> {
  if (!isDepartureStaff(ctx, member)) {
    await interaction.reply({ content: voice.denied, flags: MessageFlags.Ephemeral });
    return;
  }
  const departureId = interaction.customId.slice(DEPARTURE_IDS.reasonButton.length);
  const modal = new ModalBuilder()
    .setCustomId(`${DEPARTURE_IDS.reasonModal}${departureId}`)
    .setTitle(voice.departure.modalTitle)
    .addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId(DEPARTURE_IDS.reasonInput)
          .setLabel(voice.departure.modalLabel)
          .setStyle(TextInputStyle.Paragraph)
          .setMaxLength(MAX_REASON_LENGTH)
          .setRequired(true),
      ),
    );
  await interaction.showModal(modal);
}

export async function onReasonModal(ctx: BotContext, interaction: ModalSubmitInteraction, member: GuildMember): Promise<void> {
  // Permission revérifiée à la soumission : le rôle a pu être retiré entre-temps.
  if (!isDepartureStaff(ctx, member)) {
    await interaction.reply({ content: voice.denied, flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const departureId = interaction.customId.slice(DEPARTURE_IDS.reasonModal.length);
  const reason = interaction.fields.getTextInputValue(DEPARTURE_IDS.reasonInput);
  const updated = await ctx.departures.setReason(departureId, reason, member.id);
  if (!updated) {
    await interaction.editReply({ content: voice.error });
    return;
  }
  const full = await ctx.db.departure.findUnique({ where: { id: departureId }, include: { member: true } });
  if (full && interaction.message) {
    await interaction.message.edit({
      embeds: [
        departureEmbed({
          departureId,
          discordId: full.member.discordId,
          username: full.username,
          joinedAt: full.member.joinedAt,
          leftAt: full.leftAt,
          roles: full.roles,
          detectedOnStartup: full.detectedOnStartup,
          reason: full.reason && full.reasonByDiscordId && full.reasonAt ? { text: full.reason, byId: full.reasonByDiscordId, at: full.reasonAt } : null,
          thumbnailUrl: interaction.message.embeds[0]?.thumbnail?.url ?? null,
        }),
      ],
      allowedMentions: { parse: [] },
    });
  }
  await logRh(ctx, voice.logs.reason(`${member}`, `<@${full?.member.discordId ?? '?'}>`));
  await interaction.editReply({ content: voice.departure.reasonSaved });
}
