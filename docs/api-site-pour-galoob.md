# API du site pour Galoob — demande d'accès (v1)

**Pour :** le développeur du site · **De :** projet Community Hub (bot Discord Galoob)
**Statut :** proposition à discuter. Les noms de routes et de champs sont des suggestions : adapte-les à ce
qui existe déjà, on s'alignera côté bot.

## Routes confirmées par le développeur du site

| Date | Route | Réponses | Remarques |
|---|---|---|---|
| 21/12/2026 | `POST /api/bot-discord/voter/{idDiscord}` | `204` enregistré · `404` aucun compte lié à cet identifiant Discord | Même URL de base et même protection que le reste de l'API |

Le site stocke déjà l'identifiant Discord de ses utilisateurs : les recherches se font directement par
identifiant Discord (jamais par pseudo).

**Usage (précisé le 21/12/2026) :** Galoob appelle cette route pour chaque personne dont la **présence à une
opération a été validée par le staff**. Le site compte ces présences (page « Votes & récompenses »). Galoob
garantit de son côté qu'une présence n'est envoyée qu'une fois par personne et par opération.

**Réponse du développeur du site (21/12/2026) :** « Tu as déjà ses informations » (adresse et protection déjà
transmises au Fondateur) ; **un même appel envoyé deux fois est compté deux fois.** Galoob en tient compte : chaque
présence est réservée en base avant l'appel et n'est jamais renvoyée automatiquement après une réponse incertaine
(statut « à vérifier », renvoi uniquement sur décision du staff).

Hypothèse par défaut si les informations transmises ne disent pas autre chose :
- Adresse de base : `https://www.jetonpeche.fr` → appel complet `https://www.jetonpeche.fr/api/bot-discord/voter/{idDiscord}`.
- Protection : en-tête `Authorization: Bearer <jeton>` (section « Sécurité demandée »). C'est le réglage par
  défaut de Galoob (`SITE_API_HEADER` vide).

**Encore à obtenir :**
- **le jeton** lui-même, transmis au Fondateur hors Discord et collé uniquement dans le `.env` du bot ;

Non vérifié tant qu'une première présence n'a pas été envoyée et constatée sur le site.

## En bref

Le bot n'a besoin que de **lire** quelques informations, et d'**une seule écriture** (lier un compte Discord).
Pas besoin d'ouvrir toute l'API : un petit préfixe dédié suffit, par exemple `/api/bot/v1/…`, seul exposé
à l'extérieur du Docker.

| # | Besoin | Méthode | Priorité |
|---|---|---|---|
| 1 | Savoir si un membre Discord a un compte sur le site | `GET` | **Maintenant** |
| 2 | Lister ses personnages (univers, statut, campagne) | `GET` | **Maintenant** |
| 3 | Lier un compte Discord à un compte du site, de façon vérifiée | `POST` | **Maintenant** |
| 4 | Liste des campagnes | `GET` | Bientôt |
| 5 | Points, boutique, équipements (passerelle Arma 3) | — | Plus tard, document séparé |

## À quoi ça sert côté Discord

Parcours d'arrivée d'un nouveau joueur : règlement → présentation → **création du personnage sur le site**
→ disponibilités. Galoob doit pouvoir vérifier que le personnage existe, puis l'afficher dans le dossier de
candidature envoyé au staff (#validation-arrivées).

## 1. Compte lié à un identifiant Discord

`GET /api/bot/v1/members/by-discord/{discordId}`

- `discordId` : identifiant Discord numérique (17 à 20 chiffres), **jamais le pseudo** (il change et peut
  être dupliqué).
- `200` si un compte du site est lié à cet identifiant, `404` sinon.

```json
{
  "accountId": "123",
  "username": "Tyr",
  "createdAt": "2026-11-02T18:30:00Z",
  "profileUrl": "https://<site>/profil/123"
}
```

## 2. Personnages d'un membre

`GET /api/bot/v1/members/by-discord/{discordId}/characters`

```json
[
  {
    "id": "45",
    "name": "Nom du personnage",
    "universe": "halo",
    "status": "vivant",
    "campaign": { "id": "1", "name": "Harvest" },
    "summary": "Résumé court (500 caractères max)",
    "createdAt": "2026-11-03T20:00:00Z",
    "url": "https://<site>/personnages/45"
  }
]
```

- `universe` : `halo` ou `terrium` (ou ce que le site utilise). Les univers restent séparés.
- `status` : les valeurs du site (ex. `vivant`, `mort`…). Tu parlais de déclarer les personnages morts et de
  les lier à une campagne : ce sont exactement les infos utiles ici (`status` + `campaign`).
- Liste vide `[]` si aucun personnage.

## 3. Liaison vérifiée Discord ↔ compte du site

Objectif : être **sûr** que le compte Discord et le compte du site appartiennent à la même personne.
Deux options, au choix selon ce qui est le plus simple pour toi :

**Option A — « Se connecter avec Discord » sur le site (la plus fiable).**
Si le site gère déjà (ou peut gérer) la connexion OAuth2 Discord, il connaît l'identifiant Discord vérifié
et l'enregistre sur le compte. Aucune route supplémentaire n'est nécessaire : la route 1 suffit.

**Option B — Code de liaison.**
1. Sur sa page de profil, le joueur clique « Lier mon Discord » ; le site affiche un code à usage unique
   (ex. `K7P-4QZ`), valable 10 minutes.
2. Sur Discord, il donne ce code à Galoob.
3. Galoob appelle :

`POST /api/bot/v1/discord-links`
```json
{ "code": "K7P-4QZ", "discordId": "123456789012345678", "discordUsername": "tyr" }
```
- `201` : lié → renvoie le même objet que la route 1.
- `404` : code inconnu ou expiré · `409` : ce compte ou cet identifiant Discord est déjà lié.
- Code à usage unique, limité en nombre d'essais.

## 4. Campagnes (bientôt)

`GET /api/bot/v1/campaigns` → `[{ "id": "1", "name": "Harvest", "universe": "halo", "active": true }]`

## Sécurité demandée

- **HTTPS** obligatoire.
- **Jeton secret dédié au bot** dans un en-tête `Authorization: Bearer <jeton>` : propre au bot, révocable,
  jamais commité. Il me sera transmis hors Discord et rangé dans le fichier `.env` du bot.
- **Seules les routes ci-dessus** sont exposées ; tout le reste de l'API reste fermé dans le Docker
  (ex. via le reverse proxy).
- **Données minimales** : pas d'e-mail, pas de mot de passe ni de hash, pas d'IP, pas de données privées.
- **Pas de route qui liste tous les membres** (évite l'aspiration des données).
- **Limitation de débit** (ex. 60 requêtes/minute) et réponses d'erreur sans détails techniques.
- Plus tard, quand le bot tournera sur le VPS (IP fixe) : restreindre l'accès à l'IP du VPS.

## Questions

1. Quelle techno pour le site et l'API (langage, framework, base de données) ?
2. Le site a-t-il déjà la connexion Discord (option A), ou stocke-t-il l'identifiant Discord quelque part ?
3. Champs disponibles sur un personnage : univers, statut, campagne… et leurs valeurs possibles ?
4. Comment l'API sera-t-elle exposée : nom de domaine, reverse proxy (nginx, Traefik…) ?
5. Préfères-tu une spécification OpenAPI (Swagger) ? Je peux la fournir.
