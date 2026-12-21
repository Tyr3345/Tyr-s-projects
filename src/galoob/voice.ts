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

  operations: {
    commandDescription: 'Annoncer une opération (staff)',
    modalTitle: 'Nouvelle opération',
    fieldTitle: 'Titre de l\'opération',
    fieldDate: 'Date et heure (heure de Paris)',
    fieldDatePlaceholder: 'ex. 24/12/2026 21:00',
    fieldDescription: 'Description (facultatif)',
    dateErrors: {
      format: (typed: string) =>
        `Format de date non reconnu : « ${typed} ». Utilisez par exemple \`24/12/2026 21:00\`. Les calendriers humains restent un mystère, même pour moi.`,
      invalide: (typed: string) => `Cette date n'existe pas : « ${typed} ». J'ai vérifié deux fois. ~~Trois.~~`,
      passee: (typed: string) => `« ${typed} » est déjà passé. L'ONI maîtrise beaucoup de choses, mais pas encore le voyage dans le temps.`,
    },
    titleMissing: 'Une opération sans titre ? Même les opérations secrètes en ont un.',
    previewIntro: 'Aperçu de l\'annonce. Elle n\'est visible que par vous ~~et par moi~~ pour l\'instant.',
    publish: 'Publier l\'annonce',
    discard: 'Abandonner',
    discarded: 'Brouillon abandonné. Je l\'archive quand même. Par habitude.',
    published: (link: string) => `Annonce publiée : ${link}. La fiche de suivi est dans le salon du staff.`,
    alreadyPublished: 'Cette annonce a déjà été publiée, abandonnée, ou son heure est passée.',
    channelsMissing: 'Il me manque le salon #opérations ou le salon #staff. Lancez « npm run discord:construire » pour créer #opérations.',

    announceTitle: (title: string) => `OPÉRATION — ${title}`,
    fieldWhen: 'Début',
    fieldPresent: (n: number) => `✅ Présents (${n})`,
    fieldUncertain: (n: number) => `❔ Incertains (${n})`,
    fieldAbsent: (n: number) => `❌ Absents (${n})`,
    nobody: '—',
    more: (n: number) => `… et ${n} autre(s)`,
    footerOpen: 'Répondez avec les boutons. Vous pouvez changer d\'avis jusqu\'au début de l\'opération.',
    footerClosed: 'Réponses closes. Les présences seront validées par le staff.',
    footerCancelled: 'Opération annulée.',
    cancelledTitle: (title: string) => `OPÉRATION ANNULÉE — ${title}`,
    present: 'Présent',
    uncertain: 'Incertain',
    absent: 'Absent',

    answered: {
      PRESENT: 'Présence notée. Je compte sur vous. Littéralement : je compte tout.',
      INCERTAIN: 'Réponse « incertain » notée. L\'incertitude est humaine. Je la note quand même.',
      ABSENT: 'Absence notée. Elle sera ~~retenue contre vous~~ simplement enregistrée.',
    },
    closed: 'Les réponses à cette opération sont closes.',
    notFound: 'Opération introuvable. Elle était peut-être ~~classifiée~~ archivée.',
    membersOnly: 'Seuls les membres peuvent répondre aux opérations. Les candidats peuvent consulter l\'annonce.',

    staffTitle: (title: string) => `Suivi d'opération — ${title}`,
    staffOpen: 'Réponses ouvertes jusqu\'au début de l\'opération.',
    reschedule: 'Reporter',
    cancel: 'Annuler l\'opération',
    cancelConfirm: 'Confirmer l\'annulation',
    cancelQuestion: 'Annuler cette opération ? Les personnes ayant répondu seront prévenues. Les réponses restent archivées.',
    cancelledDone: 'Opération annulée. Les personnes ayant répondu ont été prévenues.',
    rescheduleModalTitle: 'Reporter l\'opération',
    rescheduledDone: (date: string) => `Opération reportée au ${date}. Les personnes ayant répondu ont été prévenues.`,
    notOpen: 'Cette opération n\'est plus ouverte : impossible de la modifier.',

    validationTitle: (title: string) => `Validation des présences — ${title}`,
    validationHelp: [
      'L\'opération a commencé : les réponses sont closes.',
      'Les personnes inscrites **Présent** sont présélectionnées ci-dessous. Retirez celles qui ne sont pas venues,',
      'ajoutez celles venues sans s\'inscrire, puis cliquez sur **Valider les présences**.',
      'Seules les présences validées sont envoyées au site, une seule fois par personne.',
    ].join('\n'),
    selectPlaceholder: (i: number) => `Présences — liste ${i}`,
    validate: 'Valider les présences',
    validated: (added: number, notRemoved: number) =>
      [
        `${added} présence(s) ajoutée(s).`,
        notRemoved > 0
          ? `${notRemoved} présence(s) déjà validée(s) ont été retirées de la sélection : elles sont conservées, car elles ont peut-être déjà été envoyées au site.`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    nothingToValidate: 'Aucune nouvelle présence à valider.',
    selectionSaved: 'Sélection mémorisée.',
    fieldValidated: (n: number) => `Présences validées (${n})`,
    siteStatus: {
      EN_ATTENTE: '⏳ en attente d\'envoi au site',
      ENVOYEE: '✅ enregistrée sur le site',
      AUCUN_COMPTE: '⚠️ aucun compte du site lié',
      A_VERIFIER: '❓ à vérifier sur le site',
    } as Record<string, string>,
    siteNotConfigured: 'La liaison avec le site n\'est pas encore configurée : les présences validées attendent et partiront dès qu\'elle le sera.',
    siteLastError: (e: string) => `Dernière erreur : ${e}`,
    retryNoAccount: 'Renvoyer « aucun compte »',
    retryToCheck: 'Renvoyer « à vérifier »',
    retryToCheckWarning:
      'Attention : une présence « à vérifier » a peut-être déjà été enregistrée par le site. Ne la renvoyez qu\'après avoir constaté sur le site qu\'elle manque, sinon elle risque de compter deux fois.',
    retryConfirm: 'Je confirme, renvoyer',
    requeued: (n: number) => (n > 0 ? `${n} présence(s) remise(s) en file d'envoi.` : 'Aucune présence à renvoyer.'),

    reminder: (title: string, when: string, link: string) =>
      `⏰ Rappel : l'opération **${title}** commence ${when}. ${link}\nVotre présence est attendue. Enfin, si vous avez répondu « présent ». ~~Je vérifierai.~~`,
    cancelledDm: (title: string, date: string) => `L'opération **${title}** prévue le ${date} est annulée. Vos plans sont libérés. Les miens ne le sont jamais.`,
    rescheduledDm: (title: string, when: string, link: string) =>
      `L'opération **${title}** est reportée : elle commence désormais ${when}. Vous pouvez mettre à jour votre réponse : ${link}`,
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
