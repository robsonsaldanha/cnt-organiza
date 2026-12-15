import { criarDb } from "../../src/db/cliente.js";
import { aplicarMigracoes } from "../../src/db/migrar.js";
import { urlDeTeste } from "./banco.js";

/** Aplica as migrações no banco de teste uma vez antes de todos os testes. */
export default async function () {
  const { db, fechar } = criarDb(urlDeTeste());
  try {
    await aplicarMigracoes(db);
  } finally {
    await fechar();
  }
}
