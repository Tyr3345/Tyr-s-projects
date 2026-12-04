import { Client, Events, GatewayIntentBits, type Guild } from 'discord.js';
import { fullSetupPermissions, inviteUrl } from './setup/plan.js';

const LOGIN_TIMEOUT_MS = 30_000;

export class NotInGuildError extends Error {
  override readonly name = 'NotInGuildError';
}

/**
 * Connecte le bot (intent « Guilds » uniquement : ni messages ni liste des membres),
 * exécute `work` sur le serveur, puis déconnecte toujours le bot.
 */
export async function withGuild<T>(token: string, guildId: string, work: (guild: Guild) => Promise<T>): Promise<T> {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  let timer: NodeJS.Timeout | undefined;
  try {
    const ready = new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Connexion à Discord trop longue (30 s).')), LOGIN_TIMEOUT_MS);
      client.once(Events.ClientReady, () => resolve());
    });
    ready.catch(() => undefined); // évite un rejet non géré si login() échoue avant
    await client.login(token);
    await ready;
    console.log(`Connecté en tant que ${client.user?.tag ?? 'bot'}.`);

    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) {
      const url = inviteUrl(client.user?.id ?? '', fullSetupPermissions());
      throw new NotInGuildError(
        `Le bot n'est pas sur ce serveur (ou DISCORD_GUILD_ID est faux).\nInvitez-le avec ce lien :\n\n  ${url}\n`,
      );
    }
    return await work(guild);
  } finally {
    clearTimeout(timer);
    await client.destroy();
  }
}

/** Message d'erreur compréhensible, sans jamais afficher le token. */
export function explainError(error: unknown): string {
  if (error instanceof Error) {
    if (/TokenInvalid|invalid token/i.test(`${error.name} ${error.message}`)) {
      return 'Token Discord refusé : régénérez-le dans le Developer Portal (onglet Bot → Reset Token) et mettez à jour le fichier .env.';
    }
    if (/Missing Permissions|Missing Access/i.test(error.message)) {
      return `Discord refuse l'action faute de permission (${error.message}). Vérifiez que le bot a été invité avec le lien fourni et que son rôle n'a pas été modifié.`;
    }
    if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(error.message)) {
      return 'Impossible de joindre Discord : vérifiez votre connexion internet.';
    }
    return error.message;
  }
  return String(error);
}
