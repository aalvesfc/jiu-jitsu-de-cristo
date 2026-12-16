import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const raiz = path.dirname(fileURLToPath(import.meta.url));

const alias = {
  "@": path.resolve(raiz, "src"),
  // "server-only" só existe para o bundler do Next; nos testes vira módulo vazio.
  "server-only": path.resolve(raiz, "tests/apoio/vazio.ts"),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unidade",
          include: ["tests/unidade/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        resolve: { alias },
        test: {
          name: "integracao",
          include: ["tests/integracao/**/*.test.ts"],
          environment: "node",
          // Os testes de integração usam o Supabase local (npm run db:start).
          setupFiles: ["tests/apoio/carregar-env.ts"],
          testTimeout: 30000,
          hookTimeout: 60000,
          fileParallelism: false,
        },
      },
    ],
  },
});
