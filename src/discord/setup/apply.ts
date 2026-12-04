import { ChannelType, OverwriteType, type Guild, type OverwriteResolvable } from 'discord.js';
import { normalizeName, TARGET_ROLES, type RoleKey } from '../structure/target.js';
import type { OverwriteSpec, SetupPlan } from './plan.js';

const REASON = 'Community Hub — installation (npm run discord:construire)';

/**
 * Exécute le plan sur Discord. Uniquement des CRÉATIONS : aucune modification ni suppression.
 * S'arrête à la première erreur ; relancer la commande reprend là où elle s'est arrêtée
 * (ce qui a déjà été créé est reconnu et réutilisé).
 */
export async function applyPlan(guild: Guild, plan: SetupPlan, log: (line: string) => void): Promise<void> {
  const botUserId = guild.client.user.id;
  const roles = await guild.roles.fetch();

  const roleIds = new Map<RoleKey, string>();
  for (const target of TARGET_ROLES) {
    const existing = roles.find((r) => !r.managed && normalizeName(r.name) === normalizeName(target.name));
    if (existing) roleIds.set(target.key, existing.id);
  }

  const categoryIds = new Map<string, string>();
  const channels = await guild.channels.fetch();
  for (const c of channels.values()) {
    if (c?.type === ChannelType.GuildCategory) categoryIds.set(normalizeName(c.name), c.id);
  }

  const resolve = (overwrites: readonly OverwriteSpec[]): OverwriteResolvable[] =>
    overwrites.map((o) => {
      if (o.target === 'everyone') return { id: guild.roles.everyone.id, type: OverwriteType.Role, allow: o.allow, deny: o.deny };
      if (o.target === 'bot') return { id: botUserId, type: OverwriteType.Member, allow: o.allow, deny: o.deny };
      const id = roleIds.get(o.target);
      if (!id) throw new Error(`Rôle introuvable pour la permission : ${o.target}`);
      return { id, type: OverwriteType.Role, allow: o.allow, deny: o.deny };
    });

  let done = 0;
  for (const action of plan.actions) {
    done++;
    const step = `[${done}/${plan.actions.length}]`;
    if (action.type === 'createRole') {
      const role = await guild.roles.create({
        name: action.role.name,
        permissions: action.role.permissions,
        hoist: action.role.hoist,
        mentionable: false,
        reason: REASON,
      });
      roleIds.set(action.role.key, role.id);
      log(`${step} Rôle créé : ${role.name}`);
    } else if (action.type === 'createCategory') {
      const category = await guild.channels.create({
        name: action.name,
        type: ChannelType.GuildCategory,
        permissionOverwrites: resolve(action.overwrites),
        reason: REASON,
      });
      categoryIds.set(normalizeName(action.name), category.id);
      log(`${step} Catégorie créée : ${category.name}`);
    } else {
      const parent = categoryIds.get(normalizeName(action.category));
      const channel = await guild.channels.create({
        name: action.name,
        type: action.kind === 'text' ? ChannelType.GuildText : ChannelType.GuildVoice,
        ...(parent ? { parent } : {}),
        permissionOverwrites: resolve(action.overwrites),
        reason: REASON,
      });
      log(`${step} Salon créé : ${action.kind === 'text' ? '#' : '🔊 '}${channel.name}`);
    }
  }
}
