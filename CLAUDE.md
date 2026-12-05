# Instructions pour Claude — Community Hub

## Règles du projet
- Travailler **par phases** ; présenter le plan et attendre la validation avant de développer la phase suivante.
- Ne jamais prétendre qu'une connexion Discord, une API ou une intégration Arma 3 fonctionne sans l'avoir vérifiée.
- **Aucune action sur le vrai serveur Discord** (création, modification, suppression, enregistrement de
  commandes) et **aucun déploiement VPS** sans autorisation explicite. Tout outil qui écrit sur Discord
  doit avoir un mode dry-run par défaut.
- Ne jamais supprimer, renommer ni écraser une ressource Discord existante sans approbation explicite.
- Rôles Discord ≠ grades militaires RP : les grades vivent en base de données, jamais en rôles.
- Chroniques de Terrium : **n'inventer aucun élément de lore** ; n'utiliser que les documents fournis.
- Aucun secret dans le code ni dans Git ; configuration par variables d'environnement (`.env`, exclu de Git).
- Messages, documentation et rapports en **français**.

## Technique
- Node.js 22+, TypeScript strict (ESM, `NodeNext`, imports avec extension `.js`), discord.js v14, Vitest.
- La logique métier reste pure et testable ; seuls `scripts/`, `connect.ts`, `snapshot.ts` et `setup/apply.ts` parlent à Discord.
- L'utilisateur n'est pas développeur : expliquer simplement, guides pas à pas (GUIDE-DEMARRAGE.md).
- Base : PostgreSQL + Prisma 7 (client généré dans src/generated, non commité ; adaptateur @prisma/adapter-pg).
- Textes de Galoob : uniquement dans src/galoob/voice.ts (persona définie par le Fondateur, ne pas l'étendre au lore).
- Vérifications avant commit : `npm run typecheck` et `npm test` (avec TEST_DATABASE_URL pour les tests de base).
- Cet environnement cloud n'a pas accès à discord.com : les tests réels se font sur la machine de l'utilisateur.
