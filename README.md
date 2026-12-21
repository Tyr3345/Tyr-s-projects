# Community Hub

Outils de la communauté **Community Hub** (Discord, site communautaire, serveurs Arma 3 — univers Halo et
Chroniques de Terrium).

> État : **début de projet**. Le bot sait **vérifier** le serveur (lecture seule) et **construire** les
> salons et rôles prévus. Testé automatiquement, mais **pas encore lancé sur le vrai serveur Discord**.

👉 **Pour lancer le bot pas à pas, sans connaissances techniques : [GUIDE-DEMARRAGE.md](GUIDE-DEMARRAGE.md)**
👉 **Pour faire vivre Galoob (accueil, règlement, départs) : [GUIDE-GALOOB.md](GUIDE-GALOOB.md)**

## Commandes

| Commande | Effet |
|---|---|
| `npm run galoob` | **Galoob en permanence** : accueil, choix Visiteur / Candidat, règlement, départs, opérations (`/operation`) (Ctrl+C pour arrêter) |
| `npm run db:preparer` | Prépare la base de données (à lancer après chaque mise à jour) |
| `npm run discord:verifier` | Lecture seule : compare le serveur au plan et écrit un rapport dans `reports/` |
| `npm run discord:simuler` | Affiche ce qui serait créé. **Ne modifie rien.** Affiche le lien d'invitation si le bot n'est pas sur le serveur |
| `npm run discord:construire` | Affiche le plan, demande de taper `OUI`, puis **crée** les rôles, catégories et salons manquants |
| `npm run discord:emojis:simuler` | Affiche les salons du plan qui recevraient un émoji (« avant → après »). **Ne modifie rien.** |
| `npm run discord:emojis` | Demande de taper `OUI`, puis **renomme** ces salons (nom uniquement, autorisations inchangées) |

Garanties de la construction : uniquement des créations (rien n'est supprimé, renommé, déplacé ni modifié),
relançable sans doublon, aucune permission « Administrateur » demandée ni attribuée, seul l'intent `Guilds`
est utilisé (pas de lecture des messages ni de la liste des membres).

La structure cible (rôles, salons, qui voit quoi) est définie dans
[`src/discord/structure/target.ts`](src/discord/structure/target.ts) et décrite dans
[`docs/discord-structure.md`](docs/discord-structure.md).

Configuration : copier `.env.example` en `.env` et renseigner `DISCORD_TOKEN`, `DISCORD_GUILD_ID`, et pour
`npm run galoob` : `DATABASE_URL` (PostgreSQL, ex. Neon), `REGLEMENT_URL`, `REGLEMENT_VERSION`.
**Ne jamais committer `.env`** (exclu par `.gitignore`).

## Développement

```bash
npm run typecheck
```

```bash
npm test
```

Les tests de base de données ne s'exécutent que si `TEST_DATABASE_URL` pointe vers une base PostgreSQL
**dédiée aux tests** (elle est vidée à chaque test).

## Structure

```
assets/galoob/              Mascotte (images et générateur)
docs/                       Documentation (structure Discord, demande d'API au site)
prisma/                     Schéma et migrations de la base de données
scripts/galoob.ts           npm run galoob (bot permanent)
src/bot/                    Couche Discord du bot permanent (accueil, départs, journaux)
src/db/client.ts            Connexion à PostgreSQL (Prisma)
src/galoob/                 Textes et expressions de Galoob (voice.ts : tous les textes)
src/modules/                Logique métier testée (onboarding, departures)
scripts/audit-discord.ts    npm run discord:verifier
scripts/setup-discord.ts    npm run discord:simuler / discord:construire
src/config/env.ts           Lecture et validation de la configuration
src/discord/connect.ts      Connexion au serveur, messages d'erreur lisibles
src/discord/setup/
  plan.ts                   Calcul de ce qu'il faut créer (fonction pure, testée)
  render.ts                 Affichage du plan en français
  apply.ts                  Exécution des créations sur Discord
  emojis.ts                 Ajout des émojis aux noms des salons existants
src/discord/structure/
  target.ts                 Structure cible (rôles, catégories, salons, accès privés)
  types.ts                  Instantané du serveur, indépendant de discord.js
  snapshot.ts               Lecture du serveur via discord.js → instantané
  permissions.ts            Calcul de visibilité d'un salon pour un rôle
  compare.ts                Comparaison instantané / cible (fonction pure, testée)
  report.ts                 Rapport Markdown
tests/                      Tests Vitest
```
