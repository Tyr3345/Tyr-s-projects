import { existsSync } from 'node:fs';

export interface DiscordAuditEnv {
  readonly token: string;
  readonly guildId: string;
}

const SNOWFLAKE = /^\d{17,20}$/;

export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

/** Charge `.env` s'il existe (Node >= 22, sans dépendance). Les variables déjà définies ne sont pas écrasées. */
export function loadDotEnv(path = '.env'): void {
  if (existsSync(path)) process.loadEnvFile(path);
}

/**
 * Lit et valide la configuration de l'audit Discord.
 * Les messages d'erreur ne contiennent jamais la valeur des secrets.
 */
export function readDiscordAuditEnv(source: NodeJS.ProcessEnv = process.env): DiscordAuditEnv {
  const errors: string[] = [];
  // Le Bloc-notes de Windows peut ajouter un caractère invisible (BOM) au début du fichier .env.
  const token = (source.DISCORD_TOKEN ?? source['\uFEFFDISCORD_TOKEN'])?.trim() ?? '';
  const guildId = source.DISCORD_GUILD_ID?.trim() ?? '';

  if (token === '') errors.push('DISCORD_TOKEN est vide ou absent.');
  if (!SNOWFLAKE.test(guildId)) {
    errors.push('DISCORD_GUILD_ID doit être un identifiant Discord (17 à 20 chiffres).');
  }
  if (errors.length > 0) {
    throw new ConfigError(`Configuration invalide :\n- ${errors.join('\n- ')}`);
  }
  return { token, guildId };
}

export interface BotEnv extends DiscordAuditEnv {
  readonly databaseUrl: string;
  /** Lien vers le règlement sur le site (facultatif tant qu'il n'est pas renseigné). */
  readonly rulesUrl: string | null;
  /** Version du règlement : à augmenter quand le règlement change. */
  readonly rulesVersion: string;
}

/** Configuration du bot permanent (npm run galoob). */
export function readBotEnv(source: NodeJS.ProcessEnv = process.env): BotEnv {
  const base = readDiscordAuditEnv(source);
  const errors: string[] = [];
  const databaseUrl = source.DATABASE_URL?.trim() ?? '';
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    errors.push('DATABASE_URL doit être une adresse PostgreSQL (elle commence par postgresql://).');
  }
  const rawRulesUrl = source.REGLEMENT_URL?.trim() ?? '';
  let rulesUrl: string | null = null;
  if (rawRulesUrl !== '') {
    try {
      const url = new URL(rawRulesUrl);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error();
      rulesUrl = url.toString();
    } catch {
      errors.push('REGLEMENT_URL doit être une adresse web (https://…).');
    }
  }
  if (errors.length > 0) throw new ConfigError(`Configuration invalide :\n- ${errors.join('\n- ')}`);
  return { ...base, databaseUrl, rulesUrl, rulesVersion: source.REGLEMENT_VERSION?.trim() || '1' };
}
