# Feuille de route — décisions et fonctions prévues

Ce fichier garde la trace des demandes du Fondateur qui ne peuvent pas encore être réalisées, avec les
conditions et les règles décidées. Chaque entrée indique ce qui la bloque.

---

## Relance des candidats lors de la connexion au site

**Demandé le :** 5 décembre 2026 · **Bloqué par :** l'accès à l'API du site
(voir [api-site-pour-galoob.md](api-site-pour-galoob.md)).

**Règle :** quand la liaison avec le site sera opérationnelle, **toutes les personnes ayant le rôle Candidat**
reçoivent une notification personnalisée de Galoob, comme un nouvel arrivant, les invitant à **s'inscrire à
la campagne sur le site**.

**Fonctionnement prévu :**
- Une commande réservée au staff, avec **simulation obligatoire d'abord** : Galoob affiche la liste des
  candidats qui seraient prévenus, puis on confirme avec `OUI`.
- Chaque candidat n'est prévenu **qu'une seule fois** par campagne (enregistré en base). Relancer la
  commande ne renvoie rien en double.
- Envoi **progressif** (quelques secondes entre chaque message) pour respecter les limites de Discord et ne
  pas être pris pour du spam.
- Si un candidat a fermé ses messages privés, Galoob le mentionne à la place dans un salon où il a accès.
- Les **nouveaux** candidats arrivés après la connexion du site recevront cette étape directement dans leur
  parcours d'accueil (étape « création du personnage sur le site »), sans relance séparée.
- Message rédigé dans la voix de Galoob (`src/galoob/voice.ts`), avec le lien vers la page d'inscription.

**Questions ouvertes :**
1. Les candidats ayant **déjà** un personnage inscrit à la campagne sont-ils exclus de la relance ?
   (Proposition : oui, l'API permet de le vérifier.)
2. Message privé en priorité, ou mention dans un salon ?
3. Faut-il un **rappel automatique** si le candidat ne s'est pas inscrit après quelques jours ? Si oui,
   au bout de combien de jours, et combien de rappels au maximum ?
4. Adresse de la page d'inscription à la campagne sur le site.

---

## Annonces d'opérations et vote de présence

**Demandé le :** 21 décembre 2026 · **État :** proposition en attente de validation (rien n'est programmé).
La partie Discord peut être faite tout de suite ; l'envoi au site attend la route définitive
(voir [api-site-pour-galoob.md](api-site-pour-galoob.md)).

**Fonctionnement proposé :**
1. Un membre du staff autorisé tape `/operation` : un formulaire demande le titre, la date et l'heure,
   et une description. Galoob montre un **aperçu** (visible uniquement par lui) avec un bouton « Publier ».
2. Galoob publie l'annonce avec trois boutons : **Présent**, **Absent**, **Incertain**. Le message affiche
   en direct le nombre et la liste des réponses.
3. Chacun peut **changer d'avis** jusqu'à l'heure de l'opération ; les votes se ferment ensuite
   automatiquement.
4. Chaque vote est **enregistré dans la base de Galoob** (historique conservé), puis **envoyé au site** quand
   la route sera prête. Si le site ne répond pas, Galoob réessaie plus tard : aucun vote n'est perdu, et
   un vote n'est jamais envoyé deux fois.
5. Le staff peut **reporter ou annuler** une opération ; les personnes ayant répondu sont prévenues.
6. Le vote est une **intention**, pas une présence réelle : la présence effective (et d'éventuels points)
   sera confirmée par le staff après l'opération, dans une étape ultérieure.

**À ne pas confondre :** le droit de créer une annonce est un **rôle communautaire Discord**, pas un grade RP.
Les opérations Halo et Terrium restent séparées.

**Questions ouvertes :** qui peut publier une annonce, dans quel salon, qui peut voter, et faut-il un rappel
avant l'opération.
