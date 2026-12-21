import type { SiteApiConfig } from '../config/env.js';

/**
 * Client de l'API du site (développée par le développeur du site).
 * Route confirmée le 21/12/2026 : POST /api/bot-discord/voter/{idDiscord} → 204 enregistré, 404 aucun compte lié.
 *
 * Non testé contre le vrai site : l'adresse et la protection ne sont pas encore connues.
 * La clé n'apparaît jamais dans les messages d'erreur ni dans les journaux.
 */

export type PresenceResult =
  /** 204 : le site a enregistré la présence. */
  | { readonly kind: 'enregistree' }
  /** 404 : aucun compte du site lié à cet identifiant Discord. */
  | { readonly kind: 'aucun_compte' }
  /** Le site n'a certainement rien enregistré (injoignable, accès refusé, trop de requêtes) : réessayer plus tard. */
  | { readonly kind: 'a_reessayer'; readonly error: string }
  /** Impossible de savoir si le site a enregistré (délai dépassé, erreur du site) : ne pas renvoyer automatiquement. */
  | { readonly kind: 'incertain'; readonly error: string };

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; signal: AbortSignal }) => Promise<{ status: number }>;

const SNOWFLAKE = /^\d{17,20}$/;
/** Erreurs réseau où la requête n'a pas pu atteindre le site : renvoyer ne risque pas de compter deux fois. */
const NOT_SENT_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'ERR_TLS_CERT_ALTNAME_INVALID']);

export class SiteClient {
  constructor(
    private readonly config: SiteApiConfig,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
    private readonly timeoutMs = 10_000,
  ) {}

  presenceUrl(discordId: string): string {
    return `${this.config.baseUrl}/api/bot-discord/voter/${encodeURIComponent(discordId)}`;
  }

  async recordPresence(discordId: string): Promise<PresenceResult> {
    if (!SNOWFLAKE.test(discordId)) return { kind: 'a_reessayer', error: 'identifiant Discord invalide' };
    const value = this.config.header.toLowerCase() === 'authorization' ? `Bearer ${this.config.token}` : this.config.token;
    let status: number;
    try {
      const res = await this.fetchImpl(this.presenceUrl(discordId), {
        method: 'POST',
        headers: { [this.config.header]: value },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      status = res.status;
    } catch (error) {
      const code = errorCode(error);
      if (code && NOT_SENT_CODES.has(code)) return { kind: 'a_reessayer', error: `site injoignable (${code})` };
      if (code === 'TimeoutError' || code === 'AbortError') return { kind: 'incertain', error: 'délai de réponse dépassé' };
      return { kind: 'incertain', error: `erreur réseau${code ? ` (${code})` : ''}` };
    }
    if (status === 204 || status === 200 || status === 201) return { kind: 'enregistree' };
    if (status === 404) return { kind: 'aucun_compte' };
    if (status === 401 || status === 403) return { kind: 'a_reessayer', error: `accès refusé par le site (${status}) : vérifiez SITE_API_TOKEN et SITE_API_HEADER` };
    if (status === 429) return { kind: 'a_reessayer', error: 'trop de requêtes (429)' };
    if (status >= 400 && status < 500) return { kind: 'a_reessayer', error: `requête refusée par le site (${status})` };
    return { kind: 'incertain', error: `erreur du site (${status})` };
  }
}

function errorCode(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  const cause = (error as { cause?: unknown }).cause;
  const causeCode = cause && typeof cause === 'object' ? (cause as { code?: unknown }).code : undefined;
  if (typeof causeCode === 'string') return causeCode;
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string') return code;
  return error.name === 'TimeoutError' || error.name === 'AbortError' ? error.name : null;
}
