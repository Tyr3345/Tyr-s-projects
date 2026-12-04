# Galoob — mascotte de Community Hub

IA d'administration et de renseignement. Pyramide à deux faces, œil central lumineux et deux sourcils
pour les émotions. Inspirée de l'univers Halo sans reprendre l'emblème officiel.

| Fichier | Usage |
|---|---|
| `galoob-avatar-discord.png` | Avatar du bot, sans fond (centré pour que le cercle de Discord ne coupe aucune pointe) |
| `galoob-icone-1024.png` | Icône haute définition, fond transparent |
| `galoob-<expression>.png` / `.svg` | Expressions : neutre, content, satisfait, triste, alerte, perplexe, analyse |
| `planche.png` | Aperçu de toutes les expressions |

Les `.svg` sont vectoriels : nets à toutes les tailles (site, bannières, impression).

Pour modifier les couleurs, la forme ou ajouter une expression : éditer `generate.mjs`
(tableaux `PALETTE`, `ACCENTS`, `EXPRESSIONS`), puis lancer `node assets/galoob/generate.mjs`.
