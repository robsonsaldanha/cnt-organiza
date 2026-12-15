import { existsSync, readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Carrega .env.teste (local, ignorado pelo git) se existir; no CI a variável vem do workflow.
if (existsSync(".env.teste")) {
  for (const linha of readFileSync(".env.teste", "utf8").split(/\r?\n/)) {
    const m = linha.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
  }
}

export default defineConfig({
  test: {
    // Os testes de integração compartilham um único banco de teste: um arquivo por vez.
    fileParallelism: false,
    globalSetup: ["./test/apoio/setup-global.ts"],
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
