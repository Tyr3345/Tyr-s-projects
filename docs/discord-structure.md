# Community Hub — Plan de structure Discord (proposition, à valider)

> Statut : **proposition**. Rien n'a été appliqué sur le serveur. Cette cible est codée dans
> `src/discord/structure/target.ts` et sert de référence à `npm run audit:discord` (lecture seule).
> La construction se lance avec `npm run discord:construire` (voir GUIDE-DEMARRAGE.md).
>
> **Réglages par défaut retenus pour les questions 1 à 4** (modifiables dans `target.ts`) :
> Candidat en lecture seule sur #arma3-halo ; #chroniques-de-terrium réservé au rôle Terrium (+ staff) ;
> Modérateur voit #logs mais pas #départs ; rôle Quarantaine créé. Aucun rôle ne reçoit « Administrateur »
> (le Fondateur est propriétaire du serveur et a déjà tous les droits).

---

## 1. Réglages à faire dès maintenant, à la main (sans bot)

Ces réglages natifs de Discord apportent une première protection immédiate.

| Où | Réglage recommandé | Pourquoi |
|---|---|---|
| Paramètres → Sécurité → Niveau de vérification | **Moyen** (compte Discord de plus de 5 min) ou **Élevé** (membre depuis plus de 10 min) | Freine les raids de comptes créés à la chaîne |
| Paramètres → Sécurité → Filtre de contenu explicite | **Analyser les médias de tous les membres** | Protection de base |
| Paramètres → Sécurité → **2FA obligatoire pour la modération** | **Activé** | Un compte staff volé sans 2FA ne pourra pas bannir, supprimer, etc. |
| Paramètres → AutoMod | Activer **spam de mentions** (seuil ~5), **contenu suspecté de spam**, **mots-clés** (liens d'invitation `discord.gg/`, arnaques Nitro) | Couvre une partie du futur module sécurité, gratuitement |
| Paramètres → Vue d'ensemble → Notifications par défaut | **Mentions uniquement** | Évite le bruit pour les membres |
| Rôle @everyone | Retirer : *Mentionner @everyone/@here*, *Créer des invitations* (à confirmer), *Utiliser des apps externes* | Limite les abus d'invitations et de mentions |
| Invitation publique | Une seule invitation officielle, **sans expiration**, créée par un admin ; supprimer les invitations inconnues | Maîtrise des arrivées |
| Comptes staff | 2FA activée sur chaque compte | Prérequis du réglage 2FA ci-dessus |

⚠️ **Point de sécurité important :** la permission Discord **« Administrateur »** ignore **toutes** les
restrictions de salon. Un rôle qui l'a voit **tous** les salons RH, même s'ils sont « privés ».
→ Recommandation : ne donner « Administrateur » **qu'au Fondateur** (propriétaire). Le rôle *Administrateur*
reçoit des permissions explicites (gérer les salons, rôles, messages, etc.) sans la case « Administrateur ».

---

## 2. Rôles (ordre de la hiérarchie, du plus haut au plus bas)

L'ordre compte : un rôle ne peut attribuer que les rôles **situés en dessous** de lui. Cela s'applique aussi au bot.

| # | Rôle | Nature | Remarque |
|---|---|---|---|
| 1 | Fondateur | Staff | Propriétaire. Seul rôle avec « Administrateur » |
| 2 | Administrateur | Staff | Permissions explicites, sans « Administrateur » |
| 3 | Modérateur | Staff | Modération et sécurité |
| 4 | Recruteur | Staff | Accès RH (dossiers, entretiens, départs) |
| 5 | **Bots** | Technique | **Placé ici volontairement** : le bot pourra gérer Membre, Candidat, Visiteur, Terrium et Quarantaine, mais **jamais** les rôles staff, même s'il est compromis |
| 6 | Membre | Communauté | Joueur validé |
| 7 | Terrium *(proposé)* | Communauté | Accès aux contenus Chroniques de Terrium (choix du membre, §5.4) |
| 8 | Candidat | Communauté | Parcours joueur en cours |
| 9 | Visiteur | Communauté | A répondu « non » à la première question |
| 10 | Quarantaine *(proposé)* | Sécurité | Retire l'accès en cas de doute (module sécurité) |
| — | @everyone | — | Nouvel arrivant n'ayant pas encore répondu : ne voit que #bienvenue |

Rappel du cahier des charges : **aucun grade militaire RP n'est un rôle Discord**. Les grades Halo vivront
dans la base de données.

**Permissions du bot (moindre privilège, ajoutées phase par phase)**
- Phase 2–4 : Voir les salons, Envoyer des messages, Intégrer des liens, Lire l'historique, **Gérer les rôles**.
- Phase 5 : *Gérer les salons* (tickets, vocaux temporaires), *Gérer les messages* (anti-spam),
  *Exclure temporairement*, *Expulser*, *Bannir* uniquement si on décide qu'il exécute ces actions.
- **Jamais** « Administrateur ».

---

## 3. Salons et visibilité

Légende : **L** = lecture seule, **É** = lecture et écriture, **—** = invisible. *Staff* = Fondateur, Administrateur, Modérateur, Recruteur.

### INFORMATIONS
| Salon | @everyone (non répondu) | Quarantaine | Visiteur | Candidat | Membre | Staff |
|---|---|---|---|---|---|---|
| #bienvenue | **L** (bouton d'accueil) | — | L | L | L | É |
| #annonces | — | — | L | L | L | É (Admin+) |
| #bibliothèque | — | — | L | L | L | É |
| #liens-utiles | — | — | L | L | L | É |
| #site-communauté | — | — | L | L | L | É |

### COMMUNAUTÉ
| Salon | @everyone | Quarantaine | Visiteur | Candidat | Membre | Staff |
|---|---|---|---|---|---|---|
| #général, #partage, #screenshots-et-clips | — | — | É | É | É | É |
| #présentations | — | — | L | É | L | É |
| Vocal Général, Vocal Détente | — | — | É | É | É | É |

### NOS UNIVERS (réservé aux joueurs)
| Salon | Visiteur | Candidat | Membre | Terrium | Staff |
|---|---|---|---|---|---|
| #arma3-halo | — | L *(à confirmer)* | É | — | É |
| #opérations (annonces de Galoob, réponses par boutons) | — | L | L | — | L |
| #chroniques-de-terrium | — | — | — *(à confirmer)* | É | É |
| Vocal Opérations-et-événements | — | — | É | É | É |

### ASSISTANCE
| Salon | Visiteur | Candidat | Membre | Staff | Remarque |
|---|---|---|---|---|---|
| #recrutement | L | L | L | É | Explique comment devenir joueur, avec un bouton « Devenir joueur » pour les visiteurs |
| #aide-et-support | É | É | É | É | |
| #tickets | L | L | L | É | Bouton uniquement. Chaque ticket ouvre un salon privé (auteur + staff) |

### ADMINISTRATION — PRIVÉE (refus explicite pour @everyone, **sur chaque salon** et pas seulement sur la catégorie)
| Salon | Fondateur | Admin | Modérateur | Recruteur | Bot |
|---|---|---|---|---|---|
| #staff | É | É | É | É | É |
| #modération | É | É | É | — | É |
| #logs | L | L | L *(à confirmer)* | — | É |
| #validation-arrivées | É | É | — | É | É |
| #départs | É | É | — *(à confirmer)* | É | É |
| #suivi-recrutement | É | É | — | É | É |
| #entretiens-formations | É | É | — | É | É |
| #dossiers-membres | É | É | — | É | É |
| #logs-rh | L | L | — | L | É (seul à écrire) |
| Vocal Réunion-staff | ✔ | ✔ | ✔ | ✔ | — |
| Vocal Entretiens | ✔ | ✔ | — | ✔ | — |

Pourquoi un refus explicite sur chaque salon : si un salon est déplacé ou « synchronisé » avec une autre
catégorie, il ne devient pas public par accident.

---

## 4. Choix techniques liés au Discord (pour les phases suivantes)

- **Accueil par bouton dans #bienvenue plutôt que par message privé.** Beaucoup de membres ferment leurs MP,
  alors un parcours lancé en MP échouerait silencieusement. Les réponses du bot seront « éphémères » (visibles
  seulement par la personne).
- **Acceptation du règlement enregistrée par le bot** (date, heure, version du règlement) plutôt que par le
  « filtrage d'adhésion » natif de Discord : c'est la seule façon d'avoir une **preuve** horodatée et
  versionnée. Si le filtrage natif est activé aujourd'hui, il faudra le désactiver au moment de la phase 4,
  pour éviter un double parcours.
- **Les notes internes et dossiers ne passent jamais par un salon visible du candidat.**

---

## 5. Questions à trancher

1. Les **Candidats** doivent-ils lire #arma3-halo pendant leur parcours ?
2. #chroniques-de-terrium : visible uniquement par le rôle **Terrium**, ou lisible par tous les membres ?
3. Faut-il un rôle **Halo** en plus de « Membre » (pour un membre qui ne fait que Terrium) ?
4. **Modérateur** : accès à #logs et #départs, oui ou non ?
5. **Quarantaine** : aucun accès du tout, ou un petit salon privé `#vérification` (quarantaine + modérateurs) ?
   Cela ajouterait un salon à la liste.
6. Les **responsables entretiens, formations et univers** : rôles Discord dédiés (pour les mentions ciblées),
   ou simple configuration en base associée aux rôles existants ? Je recommande la configuration en base,
   pour ne pas multiplier les rôles.
7. **Créer des invitations** : réservé au staff, ou ouvert aux membres ?
