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
  /** Accès à l'API du site. `null` tant qu'il n'est pas configuré : les présences validées attendent. */
  readonly siteApi: SiteApiConfig | null;
}

export interface SiteApiConfig {
  /** Adresse de base de l'API (sans la route), par exemple https://exemple.fr */
  readonly baseUrl: string;
  /** Nom de l'en-tête de protection. Avec `Authorization`, la clé est envoyée sous la forme « Bearer <clé> ». */
  readonly header: string;
  readonly token: string;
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
  const siteApi = readSiteApi(source, errors);
  if (errors.length > 0) throw new ConfigError(`Configuration invalide :\n- ${errors.join('\n- ')}`);
  return { ...base, databaseUrl, rulesUrl, rulesVersion: source.REGLEMENT_VERSION?.trim() || '1', siteApi };
}

const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/;

/** SITE_API_URL et SITE_API_TOKEN vont ensemble ; les deux vides = site pas encore branché (accepté). */
function readSiteApi(source: NodeJS.ProcessEnv, errors: string[]): SiteApiConfig | null {
  const rawUrl = source.SITE_API_URL?.trim() ?? '';
  const token = source.SITE_API_TOKEN?.trim() ?? '';
  const header = source.SITE_API_HEADER?.trim() || 'Authorization';
  if (rawUrl === '' && token === '') return null;
  if (rawUrl === '' || token === '') {
    errors.push('SITE_API_URL et SITE_API_TOKEN doivent être remplis tous les deux (ou laissés vides tous les deux).');
    return null;
  }
  let baseUrl = '';
  try {
    const url = new URL(rawUrl);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error();
    if (url.search !== '' || url.hash !== '' || url.username !== '' || url.password !== '') throw new Error();
    baseUrl = url.toString().replace(/\/+$/, '');
  } catch {
    errors.push('SITE_API_URL doit être une adresse sécurisée (https://…), sans paramètres.');
  }
  if (!HEADER_NAME.test(header)) errors.push('SITE_API_HEADER doit être un nom d\'en-tête (lettres, chiffres, tirets).');
  if (/[\r\n]/.test(token)) errors.push('SITE_API_TOKEN ne doit pas contenir de retour à la ligne.');
  return baseUrl === '' ? null : { baseUrl, header, token };
}
