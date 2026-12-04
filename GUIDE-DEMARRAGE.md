# Guide de démarrage — construire votre serveur Discord avec le bot

Ce guide est fait pour quelqu'un qui n'a jamais programmé. Comptez **20 minutes** la première fois.
Il est écrit pour **Windows** (les différences pour Mac sont indiquées).

> ⚠️ **Le token du bot est comme un mot de passe.** Ne le donnez à personne, ne le collez jamais dans une
> conversation (même avec Claude), ni sur Discord. Si vous pensez qu'il a fuité : Developer Portal → Bot →
> *Reset Token*, puis remplacez-le dans votre fichier `.env`.

---

## Étape 1 — Installer Node.js (une seule fois)

Node.js est le logiciel qui fait tourner le bot.

1. Allez sur **https://nodejs.org**
2. Cliquez sur le gros bouton **LTS** (version recommandée) et téléchargez l'installateur Windows.
3. Lancez-le et cliquez sur **Suivant** jusqu'au bout, sans rien changer.

## Étape 2 — Télécharger le projet

1. Allez sur **https://github.com/Tyr3345/Tyr-s-projects**
2. Cliquez sur le bouton vert **Code**, puis **Download ZIP**.
3. Faites un clic droit sur le fichier ZIP téléchargé → **Extraire tout…** → choisissez par exemple
   `Documents`. Vous obtenez un dossier `Tyr-s-projects-main`.

## Étape 3 — Créer le bot sur Discord

1. Allez sur **https://discord.com/developers/applications** et connectez-vous.
2. Cliquez sur **New Application**, nommez-la `Galoob` (ou le nom de votre choix), acceptez les conditions, **Create**.
3. Dans le menu de gauche, cliquez sur **Bot**.
4. Cliquez sur **Reset Token**, confirmez, puis **Copy**. Gardez-le pour l'étape 4 (ne le partagez pas).
5. Sur la même page, laissez **désactivées** les trois options « Privileged Gateway Intents »
   (*Presence*, *Server Members*, *Message Content*). Le bot n'en a pas besoin.

## Étape 4 — Donner au bot son token et l'identifiant du serveur

**Récupérer l'identifiant de votre serveur :**
1. Dans Discord : ⚙️ Paramètres utilisateur → **Avancés** → activez **Mode développeur**.
2. Faites un clic droit sur l'icône de votre serveur (colonne de gauche) → **Copier l'identifiant du serveur**.

**Créer le fichier de configuration :**
1. Ouvrez le dossier `Tyr-s-projects-main` dans l'Explorateur.
2. Cliquez dans la **barre d'adresse** en haut (là où est écrit le chemin du dossier), tapez `cmd` et
   appuyez sur **Entrée**. Une fenêtre noire s'ouvre : c'est l'invite de commandes, déjà placée dans le bon
   dossier. *(Sur Mac : clic droit sur le dossier → « Nouveau terminal au dossier ».)*
3. Tapez cette commande puis **Entrée** :
   ```
   copy .env.example .env
   ```
   *(Mac : `cp .env.example .env`)*
4. Puis celle-ci, qui ouvre le fichier dans le Bloc-notes :
   ```
   notepad .env
   ```
   *(Mac : `open -e .env`)*
5. Complétez les deux lignes, **sans espace ni guillemets**, puis enregistrez (Ctrl+S) et fermez :
   ```
   DISCORD_TOKEN=collez_ici_le_token_de_l_etape_3
   DISCORD_GUILD_ID=collez_ici_l_identifiant_du_serveur
   ```

## Étape 5 — Installer le bot (une seule fois)

Dans la fenêtre noire, tapez :
```
npm install
```
Attendez la fin (une à deux minutes). Des lignes « warn » peuvent apparaître : c'est normal.

## Étape 6 — Inviter le bot sur votre serveur

Tapez :
```
npm run discord:simuler
```
La première fois, le bot répond qu'il n'est pas sur le serveur et **affiche un lien**.
Copiez ce lien dans votre navigateur → choisissez votre serveur → **Continuer** → **Autoriser**.

Ce lien demande uniquement les permissions nécessaires pour créer les salons et rôles
(**jamais** « Administrateur »).

## Étape 7 — Voir ce que le bot va faire (sans risque)

Relancez :
```
npm run discord:simuler
```
Le bot affiche la liste de tout ce qu'il **créerait** : rôles, catégories, salons, et qui voit chaque salon.
**Rien n'est modifié** à cette étape. Lisez la liste tranquillement.

## Étape 8 — Construire

Quand la liste vous convient :
```
npm run discord:construire
```
Le bot réaffiche la liste puis demande de taper `OUI` (en majuscules). Il crée alors tout, une chose après
l'autre, puis vérifie le résultat.

- Il **ne supprime, ne renomme et ne déplace rien**. Votre salon « général » actuel est conservé tel quel.
- En cas de coupure ou d'erreur, relancez simplement la commande : il reprend là où il s'était arrêté et
  ne crée pas de doublons.

## Étape 9 — Les 3 réglages à faire à la main

1. **Paramètres du serveur → Rôles** : faites glisser le rôle du bot (il porte le nom du bot, par exemple « Galoob ») **juste sous
   « Recruteur »**. Ainsi le bot ne pourra jamais donner un rôle du staff.
2. Donnez-vous le rôle **Fondateur**, et attribuez les rôles du staff aux bonnes personnes.
3. **Paramètres du serveur → Sécurité** : activez **la 2FA pour la modération** et mettez le niveau de
   vérification sur **Moyen**.

Vous pouvez ensuite vérifier votre serveur à tout moment (lecture seule) :
```
npm run discord:verifier
```
Le rapport est enregistré dans le dossier `reports`.

---

## Bonus — Ajouter des émojis aux noms des salons

Exemple : `annonces` devient `📢・annonces`, `départs` devient `🚪・départs`. Seul le nom change : les
autorisations et les messages restent identiques. Les salons qui ont déjà un émoji (mis à la main) et ceux
qui ne font pas partie du plan ne sont pas touchés.

D'abord, voir la liste « avant → après » sans rien modifier :
```
npm run discord:emojis:simuler
```
Puis, si ça vous plaît (il faudra taper `OUI`) :
```
npm run discord:emojis
```
Les nouveaux salons créés plus tard par `npm run discord:construire` auront directement leur émoji.

---

## Questions fréquentes

**Le bot doit-il rester allumé ?**
Non, pas pour l'instant. Ces commandes font leur travail puis s'arrêtent. Le bot apparaît « hors ligne »
le reste du temps, c'est normal. Plus tard, quand il gérera l'accueil, les départs, etc., il devra tourner
24h/24 : il sera alors installé sur votre VPS.

**« npm n'est pas reconnu… »**
Node.js n'est pas installé, ou la fenêtre a été ouverte avant l'installation. Refaites l'étape 1, puis
fermez et rouvrez la fenêtre noire.

**« Token Discord refusé »**
Le token est faux ou a été régénéré. Refaites l'étape 3 (Reset Token) et remplacez-le dans `.env`.

**« Le bot n'est pas sur ce serveur »**
Faites l'étape 6, ou vérifiez l'identifiant du serveur dans `.env`.
