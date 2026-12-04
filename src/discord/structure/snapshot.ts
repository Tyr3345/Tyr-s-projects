import { ChannelType, OverwriteType, type Guild, type GuildBasedChannel } from 'discord.js';
import type { ChannelKind, ChannelSnapshot, GuildSnapshot, RoleSnapshot } from './types.js';

/**
 * Lit le serveur et produit un instantané. Lecture seule : aucune écriture n'est faite sur Discord.
 */
export async function takeGuildSnapshot(guild: Guild): Promise<GuildSnapshot> {
  const [roles, channels] = await Promise.all([guild.roles.fetch(), guild.channels.fetch()]);
  const me = guild.members.me ?? (await guild.members.fetchMe());

  const roleSnapshots: RoleSnapshot[] = [...roles.values()].map((r) => ({
    id: r.id,
    name: r.name,
    position: r.position,
    permissions: r.permissions.bitfield,
    managed: r.managed,
  }));

  const channelSnapshots: ChannelSnapshot[] = [];
  for (const channel of channels.values()) {
    if (channel) channelSnapshots.push(toChannelSnapshot(channel));
  }

  return {
    id: guild.id,
    name: guild.name,
    everyoneRoleId: guild.roles.everyone.id,
    botRoleId: me.roles.botRole?.id ?? null,
    settings: {
      verificationLevel: guild.verificationLevel,
      mfaLevel: guild.mfaLevel,
      explicitContentFilter: guild.explicitContentFilter,
      defaultMessageNotifications: guild.defaultMessageNotifications,
    },
    roles: roleSnapshots,
    channels: channelSnapshots,
  };
}

function toChannelSnapshot(channel: GuildBasedChannel): ChannelSnapshot {
  const overwrites =
    'permissionOverwrites' in channel
      ? [...channel.permissionOverwrites.cache.values()].map((o) => ({
          id: o.id,
          type: o.type === OverwriteType.Member ? ('member' as const) : ('role' as const),
          allow: o.allow.bitfield,
          deny: o.deny.bitfield,
        }))
      : [];
  return {
    id: channel.id,
    name: channel.name,
    kind: kindOf(channel.type),
    parentId: channel.parentId,
    overwrites,
  };
}

function kindOf(type: ChannelType): ChannelKind {
  switch (type) {
    case ChannelType.GuildCategory:
      return 'category';
    case ChannelType.GuildText:
    case ChannelType.GuildAnnouncement:
    case ChannelType.GuildForum:
      return 'text';
    case ChannelType.GuildVoice:
    case ChannelType.GuildStageVoice:
      return 'voice';
    default:
      return 'other';
  }
}
