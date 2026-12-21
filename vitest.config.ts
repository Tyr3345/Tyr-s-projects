import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Les tests de base de données partagent une même base de test : on les lance l'un après l'autre.
    fileParallelism: false,
  },
});
