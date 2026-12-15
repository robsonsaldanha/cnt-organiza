import { criarApp } from "./app.js";
import { carregarConfig } from "./config.js";
import { criarContexto } from "./contexto.js";
import { criarDb } from "./db/cliente.js";

const config = carregarConfig(process.env);
const { db, fechar } = criarDb(config.databaseUrl);
const app = criarApp({ ctx: criarContexto(config, db) });

for (const sinal of ["SIGINT", "SIGTERM"] as const) {
  process.on(sinal, () => {
    void app
      .close()
      .then(fechar)
      .then(() => process.exit(0));
  });
}

await app.listen({ port: config.porta, host: config.host });
