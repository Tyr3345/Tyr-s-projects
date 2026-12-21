/**
 * Dates saisies par le staff, toujours comprises à l'heure de Paris (heure d'été / d'hiver gérée).
 * Formats acceptés : « 24/12/2026 21:00 », « 24/12/2026 21h00 », « 24/12/2026 21h », « 24/12 21:00 »
 * (sans année : la prochaine date à venir).
 */

export const COMMUNITY_TIMEZONE = 'Europe/Paris';

const PATTERN = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{4}))?\s+(?:à\s+)?(\d{1,2})\s*[h:H]\s*(\d{2})?\s*$/;

/** Décalage (ms) entre l'heure locale du fuseau et l'heure UTC, à l'instant donné. */
function offsetAt(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** Instant correspondant à une heure locale du fuseau, ou null si cette heure n'existe pas (passage à l'heure d'été). */
export function localToInstant(year: number, month: number, day: number, hour: number, minute: number, timeZone = COMMUNITY_TIMEZONE): Date | null {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  let instant = wall - offsetAt(wall, timeZone);
  instant = wall - offsetAt(instant, timeZone);
  // Vérification aller-retour : rejette les dates impossibles (31/02) et les heures sautées.
  const back = instant + offsetAt(instant, timeZone);
  const d = new Date(back);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day || d.getUTCHours() !== hour || d.getUTCMinutes() !== minute) {
    return null;
  }
  return new Date(instant);
}

export type ParsedDate = { ok: true; date: Date } | { ok: false; reason: 'format' | 'invalide' | 'passee' };

export function parseOperationDate(input: string, now: Date, timeZone = COMMUNITY_TIMEZONE): ParsedDate {
  const m = PATTERN.exec(input);
  if (!m) return { ok: false, reason: 'format' };
  const day = Number(m[1]);
  const month = Number(m[2]);
  const hour = Number(m[4]);
  const minute = m[5] ? Number(m[5]) : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return { ok: false, reason: 'invalide' };

  if (m[3]) {
    const date = localToInstant(Number(m[3]), month, day, hour, minute, timeZone);
    if (!date) return { ok: false, reason: 'invalide' };
    return date.getTime() > now.getTime() ? { ok: true, date } : { ok: false, reason: 'passee' };
  }
  const currentYear = Number(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' }).format(now));
  for (const year of [currentYear, currentYear + 1]) {
    const date = localToInstant(year, month, day, hour, minute, timeZone);
    if (date && date.getTime() > now.getTime()) return { ok: true, date };
  }
  return { ok: false, reason: 'invalide' };
}
