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
