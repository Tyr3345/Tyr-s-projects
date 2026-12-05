# Guide — faire vivre Galoob (accueil, règlement, départs)

Suite du [GUIDE-DEMARRAGE.md](GUIDE-DEMARRAGE.md). Comptez **15 minutes** la première fois.
Galoob restera en ligne **tant que la fenêtre noire est ouverte** sur votre PC.

## Ce que Galoob fait dans cette version

- Publie dans **#bienvenue** un message avec deux boutons : **« Oui, je veux jouer »** / **« Non, juste visiter »**.
- À chaque arrivée : enregistre la personne et la mentionne dans #bienvenue.
- **Non** → rôle **Visiteur** (il pourra cliquer « Oui » plus tard).
- **Oui** → rôle **Candidat**, puis le **règlement** : bouton « Lire le règlement » (lien vers le site) et bouton
  **« J'ai lu et j'accepte »**. L'acceptation est enregistrée avec la date, l'heure et la version du règlement.
- À chaque départ : message dans **#départs** (pseudo, identifiant, date d'arrivée, durée de présence, rôles)
  avec un bouton **« Ajouter un motif »** réservé au Fondateur, aux Administrateurs et aux Recruteurs.
- Résumé de tout cela dans **#logs-rh**.
- Au démarrage : enregistre les membres déjà présents (sans les déranger) et signale les départs survenus
  pendant que votre PC était éteint.

Pas encore dans cette version : présentation, création du personnage, dossier, validation, entretiens.

---

## Étape 1 — Mettre à jour le projet

1. Sur https://github.com/Tyr3345/Tyr-s-projects : bouton vert **Code** → **Download ZIP**, puis extrayez-le.
2. **Copiez votre fichier `.env`** de l'ancien dossier vers le nouveau (à côté de `package.json`).
3. Ouvrez le fichier `.env.example` du nouveau dossier avec le Bloc-notes : trois nouvelles lignes y figurent
   (`DATABASE_URL`, `REGLEMENT_URL`, `REGLEMENT_VERSION`). Recopiez-les **à la fin de votre `.env`**.

## Étape 2 — Autoriser Galoob à voir les arrivées et les départs

1. https://discord.com/developers/applications → **Galoob** → onglet **Bot**.
2. Section **Privileged Gateway Intents** : activez **Server Members Intent** (uniquement celui-là).
3. **Save Changes**.

## Étape 3 — Créer la base de données (gratuite, en ligne)

C'est la « mémoire » de Galoob.

1. Allez sur **https://neon.tech** → **Sign up** (le plus simple : « Continue with Google » ou « GitHub »).
2. Créez un projet :
   - **Project name** : `galoob`
   - **Region** : choisissez une région en **Europe** (par exemple *Frankfurt*)
   - laissez le reste par défaut → **Create project**.
3. Sur le tableau de bord, cliquez sur **Connect**.
4. Si un interrupteur **Connection pooling** est visible, **désactivez-le**.
5. Copiez l'adresse qui commence par `postgresql://…` (bouton copier).
6. Dans votre `.env` (`notepad .env`), collez-la après `DATABASE_URL=` (sans espace ni guillemets).

> ⚠️ Cette adresse contient un mot de passe : même règle que le token, ne la partagez avec personne.

## Étape 4 — Le lien du règlement

Dans `.env`, après `REGLEMENT_URL=`, collez l'adresse de la page du règlement sur votre site
(par exemple `https://votre-site/reglement`). Laissez `REGLEMENT_VERSION=1`.
Quand vous modifierez le règlement, passez à `2` : les nouveaux candidats accepteront la nouvelle version.

Enregistrez (Ctrl+S) et fermez.

## Étape 5 — Installer et préparer la base (une seule fois par mise à jour)

Dans la fenêtre noire ouverte dans le nouveau dossier :
```
npm install
```
puis :
```
npm run db:preparer
```
La deuxième commande crée les tables dans la base. Elle doit finir par un message du genre
« All migrations have been successfully applied » (ou « No pending migrations »).

## Étape 6 — Lancer Galoob

```
npm run galoob
```
Vous devez voir :
```
Base de données : connectée.
Connecté en tant que Galoob#3684.
Message d'accueil publié dans #bienvenue.
✅ Galoob est en ligne. Laissez cette fenêtre ouverte ; Ctrl+C pour l'arrêter.
```
Galoob apparaît **en ligne** (pastille verte) sur Discord. Pour l'arrêter : cliquez dans la fenêtre noire et
faites **Ctrl + C**, ou fermez-la.

## Étape 7 — Tester

Le mieux est d'avoir un **deuxième compte Discord** (ou un ami volontaire) :

1. Regardez **#bienvenue** : le message de Galoob avec les deux boutons doit y être.
2. Faites rejoindre le deuxième compte : il est mentionné dans #bienvenue, et une ligne apparaît dans #logs-rh.
3. Avec ce compte, cliquez **« Non, juste visiter »** → il reçoit le rôle **Visiteur**.
4. Cliquez ensuite **« Oui, je veux jouer »** → rôle **Candidat** (Visiteur retiré) et message du règlement.
5. Cliquez **« J'ai lu et j'accepte »** → confirmation de Galoob.
6. Faites quitter le serveur au deuxième compte → message dans **#départs**.
7. Avec votre compte, cliquez **« Ajouter un motif »**, écrivez un motif, validez → le message est mis à jour.

Les réponses de Galoob aux boutons ne sont visibles **que par la personne qui clique**.

---

## En cas de problème

| Message | Solution |
|---|---|
| « activez Server Members Intent » | Étape 2 |
| « Base de données injoignable » | Vérifiez `DATABASE_URL` (adresse complète, sans espace), puis relancez |
| « Missing Permissions » au clic d'un bouton | Le rôle de Galoob doit être **au-dessus** de Visiteur et Candidat (Paramètres du serveur → Rôles) |
| Le message d'accueil n'apparaît pas | Vérifiez que #bienvenue existe (`npm run discord:verifier`) |
| Autre chose | Copiez-moi le message de la fenêtre noire (jamais le token ni l'adresse de la base) |

## Vos données

Galoob n'enregistre que le nécessaire : identifiant et pseudo Discord, date d'arrivée et de départ, statut
(visiteur, candidat…), acceptations du règlement, motifs de départ ajoutés par le staff, et un journal de
qui a fait quoi. Il ne lit pas le contenu des messages.
