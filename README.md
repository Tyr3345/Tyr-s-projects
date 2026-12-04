# Community Hub

Outils de la communauté **Community Hub** (Discord, site communautaire, serveurs Arma 3 — univers Halo et
Chroniques de Terrium).

> État : **début de projet**. Seul l'**audit Discord en lecture seule** existe pour l'instant.
> Rien n'a encore été testé sur le vrai serveur Discord.

## Prérequis

- Node.js 22 LTS ou plus récent (`node -v`)
- Un bot Discord créé dans le [Developer Portal](https://discord.com/developers/applications)

## Installation

```bash
npm install
```

```bash
cp .env.example .env
```

Remplissez ensuite `.env` (token du bot et identifiant du serveur). **Ne committez jamais `.env`**, il est
exclu par `.gitignore`.

## Audit Discord (lecture seule)

Compare le serveur réel à la structure cible décrite dans [`docs/discord-structure.md`](docs/discord-structure.md)
et écrit un rapport Markdown dans `reports/` (dossier exclu de Git).

Ce qu'il fait : lit les rôles, les catégories, les salons, leurs permissions et les réglages de sécurité.
Ce qu'il **ne fait pas** : aucune création, modification ou suppression ; aucune commande enregistrée ;
aucune lecture des messages ni de la liste des membres (seul l'intent `Guilds` est demandé).

### Créer et inviter le bot

1. Developer Portal → *New Application* → onglet **Bot** → *Reset Token* → copiez le token dans `.env`.
   Laissez **désactivés** les intents privilégiés (*Presence*, *Server Members*, *Message Content*).
2. Onglet **OAuth2 → URL Generator** : cochez le scope `bot`, puis la seule permission **View Channels**.
3. Ouvrez l'URL générée et invitez le bot sur votre serveur.
4. Dans Discord, activez le mode développeur (Paramètres → Avancés), faites clic droit sur le serveur →
   *Copier l'identifiant du serveur*, et collez-le dans `DISCORD_GUILD_ID`.

### Lancer l'audit

```bash
npm run audit:discord
```

Le rapport classe les constats en 🔴 critique, 🟠 attention et 🔵 info, puis liste les rôles et salons
présents, ceux à créer, et l'existant hors plan (jamais proposé à la suppression).

## Développement

```bash
npm run typecheck
```

```bash
npm test
```

## Structure

```
docs/                       Documentation (plan de structure Discord)
scripts/audit-discord.ts    Point d'entrée de l'audit (seul fichier qui se connecte à Discord)
src/config/env.ts           Lecture et validation de la configuration
src/discord/structure/
  target.ts                 Structure cible (rôles, catégories, salons, accès privés)
  types.ts                  Instantané du serveur, indépendant de discord.js
  snapshot.ts               Lecture du serveur via discord.js → instantané
  permissions.ts            Calcul de visibilité d'un salon pour un rôle
  compare.ts                Comparaison instantané / cible (fonction pure, testée)
  report.ts                 Rapport Markdown
tests/                      Tests Vitest
```
