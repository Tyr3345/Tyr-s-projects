import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AttachmentBuilder } from 'discord.js';
import type { Expression } from './voice.js';

const ASSETS = fileURLToPath(new URL('../../assets/galoob/', import.meta.url));

/**
 * Image de Galoob à joindre à un message, et l'adresse à utiliser comme vignette d'embed.
 * Renvoie null si l'image est absente (le message part alors sans image).
 */
export function expression(name: Expression): { file: AttachmentBuilder; url: string } | null {
  const fileName = `galoob-${name}.png`;
  const path = `${ASSETS}${fileName}`;
  if (!existsSync(path)) return null;
  return { file: new AttachmentBuilder(path, { name: fileName }), url: `attachment://${fileName}` };
}
