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

**Demandé le :** 21 décembre 2026 · **État :** programmé le 21/12/2026 (guide : GUIDE-GALOOB.md, section
« Opérations »). Partie Discord non encore essayée sur le vrai serveur ; envoi au site en attente de l'adresse
de l'API et de la protection (voir [api-site-pour-galoob.md](api-site-pour-galoob.md)).

**Choix validés le 21/12/2026 :** publication, report, annulation et validation par le Fondateur et les
Administrateurs ; annonces dans un nouveau salon #opérations (seul Galoob y écrit) ; fiche de suivi et
validation dans #staff ; réponses réservées aux membres (et au staff) ; rappel privé une heure avant aux
Présent / Incertain. Opérations Halo uniquement pour l'instant.

**But (précisé le 21/12/2026) :** enregistrer sur le site la présence d'une personne **seulement quand
elle a été validée** dans le message de validation de Galoob. Le site compte ces présences
(page « Votes & récompenses » : paliers, par exemple 10 présences = +1 CR — taux fixés par le site, pas par Galoob).

**Fonctionnement proposé :**
1. **Annonce.** Un membre du staff autorisé tape `/operation` : titre, date et heure, description. Galoob
   montre un aperçu, puis publie l'annonce avec trois boutons **Présent / Absent / Incertain**. Le message
   affiche les réponses en direct ; on peut changer d'avis jusqu'à l'heure de l'opération.
2. **Message de validation.** Après l'opération, Galoob envoie dans un salon privé du staff un message
   listant les personnes inscrites « Présent ». Le staff coche ou décoche chaque personne, peut **ajouter**
   quelqu'un venu sans s'inscrire, puis clique sur **Valider les présences**.
3. **Envoi au site.** Pour chaque personne validée, Galoob appelle
   `POST /api/bot-discord/voter/{idDiscord}` :
   - `204` → présence enregistrée sur le site ;
   - `404` → aucun compte du site lié à ce Discord : Galoob le signale au staff, rien n'est perdu.
4. **Jamais deux fois.** Galoob garde en base chaque présence validée (une seule par personne et par
   opération). Revalider ou recliquer n'envoie rien en double. Si le site ne répond pas, Galoob réessaie
   plus tard.
5. Le staff peut **reporter ou annuler** une opération ; les personnes ayant répondu sont prévenues.

**À ne pas confondre :** le droit de publier ou de valider est un **rôle communautaire Discord**, pas un
grade RP. Les opérations Halo et Terrium restent séparées.

**Confirmé par le développeur du site :** un appel envoyé deux fois est compté deux fois. La protection contre
le double envoi de Galoob est donc indispensable (aucun renvoi automatique d'une présence « à vérifier »).

**Questions ouvertes :** opérations Terrium (plus tard, séparées).
