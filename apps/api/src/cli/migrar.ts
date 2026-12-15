import { criarDb } from "../db/cliente.js";
import { aplicarMigracoes } from "../db/migrar.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL ausente");
const { db, fechar } = criarDb(url);
await aplicarMigracoes(db);
await fechar();
console.log("Migrações aplicadas.");
