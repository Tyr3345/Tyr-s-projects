import { describe, expect, it } from 'vitest';
import { hasAnyRole } from '../src/bot/context.js';
import { departureEmbed } from '../src/bot/departures.js';
import { ConfigError, readBotEnv } from '../src/config/env.js';
import { normalizeName } from '../src/discord/structure/target.js';
import { formatDuration, voice } from '../src/galoob/voice.js';
import { statusFromRoles } from '../src/modules/onboarding/service.js';

const BASE = { DISCORD_TOKEN: 't', DISCORD_GUILD_ID: '123456789012345678' };

describe('configuration du bot', () => {
  it('accepte une configuration complète', () => {
    const env = readBotEnv({ ...BASE, DATABASE_URL: 'postgresql://u:p@h/db?sslmode=require', REGLEMENT_URL: 'https://site.example/reglement' });
    expect(env).toMatchObject({ rulesUrl: 'https://site.example/reglement', rulesVersion: '1' });
  });
  it('le lien du règlement est facultatif, la base est obligatoire', () => {
    expect(readBotEnv({ ...BASE, DATABASE_URL: 'postgres://h/db' }).rulesUrl).toBeNull();
    expect(() => readBotEnv({ ...BASE })).toThrow(ConfigError);
    expect(() => readBotEnv({ ...BASE, DATABASE_URL: 'postgres://h/db', REGLEMENT_URL: 'javascript:alert(1)' })).toThrow(/REGLEMENT_URL/);
  });
  it('ne divulgue pas l\'adresse de la base dans les erreurs', () => {
    try {
      readBotEnv({ ...BASE, DATABASE_URL: 'mysql://secret-password@h/db' });
    } catch (e) {
      expect((e as Error).message).not.toContain('secret-password');
    }
  });
});

describe('permissions', () => {
  it('seuls Fondateur, Administrateur et Recruteur gèrent les départs', () => {
    const staff = ['fondateur', 'administrateur', 'recruteur'];
    expect(hasAnyRole(['Recruteur'], staff)).toBe(true);
    expect(hasAnyRole(['@everyone', 'Membre', 'Modérateur'], staff)).toBe(false);
    expect(hasAnyRole(['🛡️ Administrateur'], staff)).toBe(true);
  });
});

describe('statut déduit des rôles (membres déjà présents)', () => {
  it.each([
    [['Membre'], 'MEMBRE'],
    [['Modérateur'], 'MEMBRE'],
    [['Candidat'], 'CANDIDAT'],
    [['Visiteur'], 'VISITEUR'],
    [['@everyone'], 'NOUVEAU'],
  ] as const)('%j → %s', (roles, expected) => {
    expect(statusFromRoles(roles, normalizeName)).toBe(expected);
  });
});

describe('textes de Galoob', () => {
  it('durées lisibles', () => {
    const t = new Date('2026-01-01T00:00:00Z');
    expect(formatDuration(t, new Date('2026-01-01T00:30:00Z'))).toBe('moins d\'une heure');
    expect(formatDuration(t, new Date('2026-01-01T05:00:00Z'))).toBe('5 heures');
    expect(formatDuration(t, new Date('2026-01-12T00:00:00Z'))).toBe('11 jours');
    expect(formatDuration(t, new Date('2026-04-15T00:00:00Z'))).toBe('3 mois');
    expect(formatDuration(t, new Date('2028-02-01T00:00:00Z'))).toBe('2 ans');
  });
  it('les textes respectent les limites de Discord', () => {
    expect(voice.panel.description.length).toBeLessThan(4096);
    expect(voice.panel.yes.length).toBeLessThanOrEqual(80);
    expect(voice.player.accept.length).toBeLessThanOrEqual(80);
    expect(voice.departure.modalLabel.length).toBeLessThanOrEqual(45);
  });
});

describe('message de départ', () => {
  it('affiche les informations utiles et le motif', () => {
    const e = departureEmbed({
      departureId: 'd1',
      discordId: '123456789012345678',
      username: 'tyr',
      joinedAt: new Date('2026-01-01T00:00:00Z'),
      leftAt: new Date('2026-04-15T00:00:00Z'),
      roles: ['Membre'],
      detectedOnStartup: true,
      reason: { text: 'Inactif', byId: '987654321098765432', at: new Date('2026-04-16T00:00:00Z') },
      thumbnailUrl: null,
    }).toJSON();
    const fields = Object.fromEntries((e.fields ?? []).map((f) => [f.name, f.value]));
    expect(e.description).toContain('tyr');
    expect(e.description).toContain('redémarrage');
    expect(fields['Présence']).toBe('3 mois');
    expect(fields['Motif']).toContain('Inactif');
    expect(fields['Motif']).toContain('<@987654321098765432>');
  });
});
