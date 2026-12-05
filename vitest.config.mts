import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "src/test/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Testes de integração (*.int.test.ts) usam um Postgres real indicado em
    // TEST_DATABASE_URL e são pulados quando ela não existe. Nunca aponte
    // TEST_DATABASE_URL para o banco de produção.
    testTimeout: 15_000,
  },
});
