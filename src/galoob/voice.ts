/**
 * Tous les textes de Galoob, au même endroit, pour pouvoir les modifier sans toucher au reste.
 *
 * Personnage (défini par le Fondateur) : IA de l'ONI, ancien superintendant. Bienveillance de façade ;
 * jeux de mots, doubles sens et lapsus (texte ~~barré~~) trahissent sa malice. Reste alignée sur ses
 * créateurs et l'ONI, en tant qu'IA militaire. Intelligente, mais pas une IA « maligne » à la Cortana.
 * Vouvoiement. Aucun élément de lore inventé au-delà de ce cadre.
 */

export type Expression =
  | 'neutre'
  | 'content'
  | 'satisfait'
  | 'triste'
  | 'alerte'
  | 'perplexe'
  | 'mechant'
  | 'malicieux'
  | 'analyse';

export const STEP_LABELS: Record<string, string> = {
  CHOIX: 'choix du parcours',
  REGLEMENT: 'règlement intérieur',
  PRESENTATION: 'présentation',
  PERSONNAGE: 'création du personnage sur le site',
  DISPONIBILITES: 'disponibilités pour l\'entretien',
  TERMINE: 'parcours terminé',
};

export const voice = {
  panel: {
    title: 'GALOOB — Intelligence administrative',
    description: [
      'Bienvenue. Je suis **Galoob**, intelligence artificielle d\'administration et de renseignement.',
      'Ancien superintendant, désormais au service de Community Hub. Et de l\'ONI, naturellement.',
      '',
      'Votre arrivée a été ~~enregistrée, analysée et classée~~ chaleureusement accueillie.',
      '',
      '**Souhaitez-vous rejoindre Community Hub en tant que joueur ?**',
    ].join('\n'),
    footer: 'Votre réponse sera conservée dans votre dossier. Pour votre confort.',
    yes: 'Oui, je veux jouer',
    no: 'Non, juste visiter',
  },

  arrivalPing: (mention: string) =>
    `${mention}, nouvelle signature détectée. Merci de répondre à la question ci-dessus. ` +
    'Il n\'y a pas de mauvaise réponse. ~~Enfin, presque.~~',

  visitor: {
    done: [
      'Statut **Visiteur** attribué. Les espaces publics de la communauté vous sont ouverts.',
      'Si vous changez d\'avis, le bouton « Oui, je veux jouer » reste à votre disposition.',
      '',
      'Je garde un œil sur vous. Je n\'en ai qu\'un, mais il est très attentif.',
    ].join('\n'),
    alreadyPlayer: 'Vous êtes déjà engagé dans le parcours joueur. Revenir en arrière ? L\'ONI n\'a pas prévu de formulaire pour ça.',
  },

  player: {
    rules: [
      'Excellente décision. Statut **Candidat** attribué.',
      '',
      '**Étape 1 : le règlement intérieur.** Lisez-le attentivement : il fait foi. Moi aussi.',
      'Confirmez ensuite **explicitement** votre accord. Une lecture n\'est pas une acceptation : l\'ONI tient à ses signatures.',
    ].join('\n'),
    rulesNoUrl: '⚠️ Le lien vers le règlement n\'est pas encore configuré. Demandez-le au staff avant d\'accepter.',
    readRules: 'Lire le règlement',
    accept: 'J\'ai lu et j\'accepte le règlement',
    resume: (step: string) => `Votre parcours reprend là où vous l'aviez laissé : **${step}**.`,
    alreadyMember: 'Vous êtes déjà membre de Community Hub. Votre dossier est complet. Pour l\'instant.',
  },

  rules: {
    accepted: (version: string, date: string) =>
      [
        `Signature enregistrée le ${date} (règlement, version ${version}).`,
        'Merci pour votre coopération ~~obligatoire~~ volontaire.',
        '',
        '**Prochaine étape : votre présentation.** Ce module est en cours de déploiement ; le staff vous guidera en attendant.',
      ].join('\n'),
    alreadyAccepted: 'Vous avez déjà accepté cette version du règlement. Je n\'oublie rien. C\'est un peu mon métier.',
    notCandidate: 'Cette étape est réservée aux candidats joueurs. Cliquez d\'abord sur « Oui, je veux jouer ».',
  },

  departure: {
    title: 'Départ d\'un membre',
    description: (username: string) => `Signal perdu : **${username}** a quitté le serveur.`,
    startupNote: 'Constaté au redémarrage de Galoob : date approximative.',
    fieldId: 'Identifiant Discord',
    fieldJoined: 'Arrivée',
    fieldDuration: 'Présence',
    fieldRoles: 'Rôles au départ',
    fieldReason: 'Motif',
    noReason: '_Non renseigné_',
    footer: 'Aucune donnée RP n\'a été supprimée. Je garde tout. Par précaution.',
    addReason: 'Ajouter un motif',
    modalTitle: 'Motif du départ',
    modalLabel: 'Motif (visible par le staff uniquement)',
    reasonSaved: 'Motif enregistré et historisé.',
    reasonBy: (mention: string, date: string) => `par ${mention}, le ${date}`,
  },

  denied: 'Accès refusé. Votre niveau d\'habilitation est insuffisant. Rien de personnel.',
  error: 'Anomalie détectée. Ce n\'est pas un bug, c\'est ~~une fonctionnalité~~ un incident en cours d\'analyse. Réessayez dans un instant.',

  logs: {
    arrival: (m: string, returning: boolean) => `🟢 ${returning ? 'Retour' : 'Arrivée'} : ${m}`,
    visitor: (m: string) => `👁️ Visiteur : ${m}`,
    candidate: (m: string) => `📝 Candidat : ${m}`,
    rules: (m: string, v: string) => `✅ Règlement v${v} accepté : ${m}`,
    departure: (m: string) => `🚪 Départ : ${m}`,
    reason: (staff: string, m: string) => `✏️ Motif de départ ajouté par ${staff} pour ${m}`,
    imported: (n: number) => `📥 ${n} membre(s) déjà présent(s) enregistré(s) dans la base au démarrage.`,
  },
} as const;

/** Date et heure en français, dans le fuseau de la communauté. */
export function formatDate(date: Date, timeZone = 'Europe/Paris'): string {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone }).format(date);
}

/** Durée lisible : « 3 mois », « 12 jours », « 5 heures »… */
export function formatDuration(from: Date, to: Date): string {
  const ms = Math.max(0, to.getTime() - from.getTime());
  const hours = Math.floor(ms / 3_600_000);
  const days = Math.floor(hours / 24);
  if (days >= 365) return plural(Math.floor(days / 365), 'an');
  if (days >= 30) return `${Math.floor(days / 30)} mois`;
  if (days >= 1) return plural(days, 'jour');
  if (hours >= 1) return plural(hours, 'heure');
  return 'moins d\'une heure';
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}
