import { hasAdministrator, roleCanView } from './permissions.js';
import {
  ADMINISTRATOR_ALLOWED,
  normalizeName,
  TARGET_CATEGORIES,
  TARGET_ROLES,
  type RoleKey,
  type TargetChannel,
} from './target.js';
import type { ChannelSnapshot, GuildSnapshot, RoleSnapshot } from './types.js';

export type Severity = 'critique' | 'attention' | 'info';

export interface Finding {
  readonly severity: Severity;
  readonly code: string;
  readonly message: string;
}

export interface AuditResult {
  readonly guildName: string;
  readonly findings: readonly Finding[];
  readonly rolesFound: readonly string[];
  readonly rolesMissing: readonly string[];
  readonly channelsFound: readonly string[];
  readonly channelsMissing: readonly string[];
  /** Salons existants qui ne figurent pas dans le plan (aucune suppression n'est proposée). */
  readonly channelsOutsidePlan: readonly string[];
}

const SEVERITY_ORDER: Record<Severity, number> = { critique: 0, attention: 1, info: 2 };

/** Compare l'instantané du serveur à la structure cible. Fonction pure, sans appel Discord. */
export function auditGuild(guild: GuildSnapshot): AuditResult {
  const findings: Finding[] = [];
  const add = (severity: Severity, code: string, message: string): void => {
    findings.push({ severity, code, message });
  };

  checkSettings(guild, add);

  // ---- Rôles -------------------------------------------------------------
  const assignableRoles = guild.roles.filter((r) => r.id !== guild.everyoneRoleId);
  const rolesByKey = new Map<RoleKey, RoleSnapshot>();
  const rolesFound: string[] = [];
  const rolesMissing: string[] = [];

  for (const target of TARGET_ROLES) {
    const matches = assignableRoles.filter((r) => !r.managed && normalizeName(r.name) === normalizeName(target.name));
    const first = matches[0];
    if (!first) {
      rolesMissing.push(target.proposed ? `${target.name} (proposé)` : target.name);
      continue;
    }
    if (matches.length > 1) {
      add('attention', 'role.duplicate', `Le rôle « ${target.name} » existe ${matches.length} fois.`);
    }
    rolesByKey.set(target.key, first);
    rolesFound.push(first.name);
  }

  for (const role of guild.roles) {
    if (!hasAdministrator(role)) continue;
    const key = keyOf(rolesByKey, role);
    if (key && ADMINISTRATOR_ALLOWED.includes(key)) continue;
    if (role.id === guild.botRoleId) {
      add('critique', 'role.admin.bot', `Le bot possède la permission « Administrateur » via « ${role.name} ». Retirez-la (moindre privilège).`);
    } else if (role.managed) {
      add('attention', 'role.admin.integration', `L'intégration « ${role.name} » possède « Administrateur » : elle voit tous les salons, y compris RH.`);
    } else {
      add('critique', 'role.admin', `Le rôle « ${role.name} » possède « Administrateur » : il voit tous les salons privés (RH, départs, logs) quelles que soient leurs restrictions.`);
    }
  }

  checkHierarchy(guild, rolesByKey, add);

  // ---- Catégories et salons ---------------------------------------------
  const channelsFound: string[] = [];
  const channelsMissing: string[] = [];
  const matchedIds = new Set<string>();
  const categories = guild.channels.filter((c) => c.kind === 'category');

  for (const targetCategory of TARGET_CATEGORIES) {
    const category = categories.find((c) => normalizeName(c.name) === normalizeName(targetCategory.name));
    if (category) {
      matchedIds.add(category.id);
      if (targetCategory.private) {
        const everyone = guild.roles.find((r) => r.id === guild.everyoneRoleId);
        if (everyone && roleCanView(guild, everyone, category)) {
          add('attention', 'category.public', `La catégorie « ${category.name} » est visible par @everyone alors qu'elle doit être privée.`);
        }
      }
    } else {
      channelsMissing.push(`Catégorie ${targetCategory.name}`);
    }

    for (const target of targetCategory.channels) {
      const label = displayName(target);
      const matches = guild.channels.filter(
        (c) => c.kind === target.kind && normalizeName(c.name) === normalizeName(target.name),
      );
      const channel = matches[0];
      if (!channel) {
        channelsMissing.push(`${label} (${targetCategory.name})`);
        continue;
      }
      matches.forEach((c) => matchedIds.add(c.id));
      channelsFound.push(label);
      if (matches.length > 1) {
        add('attention', 'channel.duplicate', `Le salon ${label} existe ${matches.length} fois.`);
      }
      if (category && channel.parentId !== category.id) {
        const parent = guild.channels.find((c) => c.id === channel.parentId);
        add('info', 'channel.category', `${label} est dans « ${parent?.name ?? 'aucune catégorie'} » au lieu de « ${targetCategory.name} ».`);
      }
      for (const c of matches) checkExposure(guild, rolesByKey, target, c, add);
    }
  }

  const welcome = guild.channels.find((c) => c.kind === 'text' && normalizeName(c.name) === 'bienvenue');
  const everyoneRole = guild.roles.find((r) => r.id === guild.everyoneRoleId);
  if (welcome && everyoneRole && !roleCanView(guild, everyoneRole, welcome)) {
    add('info', 'welcome.hidden', '#bienvenue n\'est pas visible par @everyone : un nouvel arrivant sans rôle ne pourra pas lancer l\'accueil.');
  }

  const channelsOutsidePlan = guild.channels
    .filter((c) => !matchedIds.has(c.id) && (c.kind === 'text' || c.kind === 'voice' || c.kind === 'category'))
    .map((c) => (c.kind === 'text' ? `#${c.name}` : c.kind === 'category' ? `Catégorie ${c.name}` : c.name));

  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  return {
    guildName: guild.name,
    findings,
    rolesFound,
    rolesMissing,
    channelsFound,
    channelsMissing,
    channelsOutsidePlan,
  };
}

type Add = (severity: Severity, code: string, message: string) => void;

function checkSettings(guild: GuildSnapshot, add: Add): void {
  const s = guild.settings;
  if (s.verificationLevel < 2) {
    add('attention', 'settings.verification', 'Niveau de vérification inférieur à « Moyen » : les comptes tout juste créés peuvent écrire immédiatement (risque de raid).');
  }
  if (s.mfaLevel < 1) {
    add('attention', 'settings.mfa', 'La 2FA n\'est pas exigée pour les actions de modération : un compte staff volé pourrait bannir ou supprimer sans obstacle.');
  }
  if (s.explicitContentFilter < 2) {
    add('info', 'settings.explicit', 'Le filtre de contenu explicite n\'analyse pas les médias de tous les membres.');
  }
  if (s.defaultMessageNotifications !== 1) {
    add('info', 'settings.notifications', 'Les notifications par défaut ne sont pas réglées sur « Mentions uniquement ».');
  }
}

function checkHierarchy(guild: GuildSnapshot, rolesByKey: Map<RoleKey, RoleSnapshot>, add: Add): void {
  const present = TARGET_ROLES.flatMap((t) => {
    const role = rolesByKey.get(t.key);
    return role ? [{ target: t, role }] : [];
  });
  for (let i = 0; i + 1 < present.length; i++) {
    const higher = present[i];
    const lower = present[i + 1];
    if (higher && lower && higher.role.position < lower.role.position) {
      add('attention', 'role.order', `« ${lower.role.name} » est placé au-dessus de « ${higher.role.name} » dans la hiérarchie.`);
    }
  }

  const botRole = guild.roles.find((r) => r.id === guild.botRoleId);
  if (!botRole) return;
  for (const { target, role } of present) {
    if (target.group === 'staff' && botRole.position > role.position) {
      add('critique', 'bot.above_staff', `Le rôle du bot est au-dessus de « ${role.name} » : il pourrait attribuer ce rôle staff. Placez-le sous Recruteur.`);
    }
    if ((target.group === 'communaute' || target.group === 'securite') && botRole.position < role.position) {
      add('info', 'bot.below_managed', `Le rôle du bot est sous « ${role.name} » : il ne pourra pas l'attribuer plus tard (phase 4).`);
    }
  }
}

function checkExposure(
  guild: GuildSnapshot,
  rolesByKey: Map<RoleKey, RoleSnapshot>,
  target: TargetChannel,
  channel: ChannelSnapshot,
  add: Add,
): void {
  if (!target.viewers) return;
  const label = displayName(target);
  const allowed = new Set<RoleKey>([...target.viewers, ...(target.optionalViewers ?? [])]);

  const everyone = guild.roles.find((r) => r.id === guild.everyoneRoleId);
  if (everyone && roleCanView(guild, everyone, channel)) {
    add('critique', 'private.everyone', `${label} est visible par @everyone (tout le serveur).`);
  }

  for (const role of guild.roles) {
    if (role.id === guild.everyoneRoleId || role.managed || hasAdministrator(role)) continue;
    if (!roleCanView(guild, role, channel)) continue;
    const key = keyOf(rolesByKey, role);
    if (key && allowed.has(key)) continue;
    add('critique', 'private.exposed', `${label} est visible par le rôle « ${role.name} », qui ne devrait pas y avoir accès.`);
  }

  for (const key of target.viewers) {
    const role = rolesByKey.get(key);
    if (role && !roleCanView(guild, role, channel)) {
      add('attention', 'private.missing_access', `Le rôle « ${role.name} » ne voit pas ${label} alors qu'il devrait.`);
    }
  }

  const memberOverwrites = channel.overwrites.filter((o) => o.type === 'member').length;
  if (memberOverwrites > 0) {
    add('info', 'private.member_overwrites', `${label} contient ${memberOverwrites} exception(s) individuelle(s) par membre, à vérifier à la main.`);
  }
}

function keyOf(rolesByKey: Map<RoleKey, RoleSnapshot>, role: RoleSnapshot): RoleKey | undefined {
  for (const [key, r] of rolesByKey) if (r.id === role.id) return key;
  return undefined;
}

function displayName(target: TargetChannel): string {
  return target.kind === 'text' ? `#${target.name}` : `🔊 ${target.name}`;
}
