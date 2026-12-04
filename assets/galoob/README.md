# Galoob — mascotte de Community Hub

IA d'administration et de renseignement. Style ONI : pyramide à deux faces (noire à gauche, blanche à
droite), œil central en anneau et deux sourcils de couleur inverse pour les émotions. Un fin contour blanc
la garde lisible sur fond sombre comme sur fond clair.

| Fichier | Usage |
|---|---|
| `galoob-avatar-discord.png` | Avatar du bot, sans fond (centré pour que le cercle de Discord ne coupe aucune pointe) |
| `galoob-icone-1024.png` | Icône haute définition, fond transparent |
| `galoob-<expression>.png` / `.svg` | Expressions : neutre, content, satisfait, triste, alerte, perplexe, mechant, malicieux, analyse |
| `planche.png` | Aperçu de toutes les expressions |

Les `.svg` sont vectoriels : nets à toutes les tailles (site, bannières, impression).

Pour modifier les couleurs, la forme ou ajouter une expression : éditer `generate.mjs`
(couleurs `BLACK` / `WHITE`, tableau `EXPRESSIONS`), puis lancer `node assets/galoob/generate.mjs`.
