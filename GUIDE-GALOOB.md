# Guide — faire vivre Galoob (accueil, règlement, départs, opérations)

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

- **Opérations** : annonces avec réponses Présent / Incertain / Absent, rappel, validation des présences par
  le staff et envoi au site (détails dans la section « Opérations » plus bas).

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

## Opérations (nouveau)

### Mise en place (une seule fois)

1. Mettez le projet à jour (Étape 1). Dans `.env.example`, trois nouvelles lignes `SITE_API_…` : recopiez-les à la
   fin de votre `.env` **en les laissant vides** pour l'instant.
2. Dans la fenêtre noire : `npm install`, puis `npm run db:preparer` (ajoute les tables des opérations).
3. `npm run discord:simuler` : la simulation doit proposer **un seul ajout**, le salon **#📅・opérations**.
   Si c'est bien le cas : `npm run discord:construire` et tapez `OUI`. Rien d'existant n'est modifié.
4. `npm run galoob`. La fenêtre doit afficher **« Commande /operation disponible sur le serveur. »**
   Si elle signale un problème d'enregistrement de la commande, elle affiche un lien : ouvrez-le pour réinviter
   Galoob (il n'est pas expulsé, ses rôles restent), puis relancez `npm run galoob`.

### Utilisation

1. **Annoncer** (Fondateur et Administrateurs) : dans n'importe quel salon, tapez `/operation`. Un formulaire
   demande le titre, la date (heure de Paris, par exemple `24/12/2026 21:00`) et une description. Galoob montre
   un aperçu visible par vous seul : **Publier l'annonce** ou **Abandonner**.
2. **Répondre** (membres et staff) : boutons **Présent / Incertain / Absent** sous l'annonce dans #opérations.
   On peut changer d'avis jusqu'à l'heure de début. Les candidats voient l'annonce mais ne peuvent pas répondre.
3. **Suivi** : une fiche apparaît dans **#staff** avec les compteurs et les boutons **Reporter** et
   **Annuler l'opération** (les personnes ayant répondu sont prévenues en message privé).
4. **Rappel** : une heure avant, message privé aux personnes ayant répondu Présent ou Incertain.
5. **Validation** : à l'heure de début, les réponses se ferment et la fiche dans #staff devient le
   **message de validation**. Les « Présent » sont présélectionnés : retirez les absents, ajoutez les personnes
   venues sans s'inscrire, puis **Valider les présences**. Vous pourrez encore ajouter un oubli plus tard.
6. **Envoi au site** : chaque présence validée est envoyée **une seule fois** au site. La fiche affiche l'état
   de chacune : ✅ enregistrée, ⚠️ aucun compte du site lié, ❓ à vérifier, ⏳ en attente.
   - **⚠️ aucun compte** : la personne doit lier son Discord sur le site, puis cliquez **Renvoyer « aucun compte »**.
   - **❓ à vérifier** : le site n'a pas répondu clairement ; la présence a *peut-être* été comptée. Vérifiez sur le
     site avant de cliquer **Renvoyer « à vérifier »**, sinon elle risque de compter deux fois.

### Brancher le site (quand le développeur du site aura donné les informations)

Dans `.env`, remplissez `SITE_API_URL` (adresse de base, par exemple `https://exemple.fr`) et `SITE_API_TOKEN`
(la clé, **à coller uniquement dans ce fichier**, jamais sur Discord). Si le site attend un autre en-tête que
`Authorization`, indiquez son nom dans `SITE_API_HEADER`. Relancez Galoob : les présences en attente partent
automatiquement. Tant que ce n'est pas rempli, rien n'est perdu : elles attendent.

> Cette liaison n'a pas encore pu être testée avec le vrai site. Faites un premier essai avec une seule
> présence et vérifiez sur le site qu'elle apparaît bien.

---

## En cas de problème

| Message | Solution |
|---|---|
| « activez Server Members Intent » | Étape 2 |
| « Base de données injoignable » | Vérifiez `DATABASE_URL` (adresse complète, sans espace), puis relancez |
| « Missing Permissions » au clic d'un bouton | Le rôle de Galoob doit être **au-dessus** de Visiteur et Candidat (Paramètres du serveur → Rôles) |
| Le message d'accueil n'apparaît pas | Vérifiez que #bienvenue existe (`npm run discord:verifier`) |
| `/operation` n'apparaît pas | Voir « Opérations → Mise en place », point 4 |
| « Il me manque le salon #opérations ou le salon #staff » | Point 3 de la mise en place |
| « accès refusé par le site (401/403) » dans la fenêtre noire | Vérifiez `SITE_API_TOKEN` et `SITE_API_HEADER` |
| Autre chose | Copiez-moi le message de la fenêtre noire (jamais le token ni l'adresse de la base) |

## Vos données

Galoob n'enregistre que le nécessaire : identifiant et pseudo Discord, date d'arrivée et de départ, statut
(visiteur, candidat…), acceptations du règlement, motifs de départ ajoutés par le staff, et un journal de
qui a fait quoi. Pour les opérations : les réponses (présent, incertain, absent), les présences validées et
l'état de leur envoi au site. Il ne lit pas le contenu des messages.
