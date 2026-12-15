import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { createPool } from "mysql2/promise";
import * as schema from "./schema.js";

export type Db = MySql2Database<typeof schema>;

const LOCAIS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function criarDb(url: string): { db: Db; fechar(): Promise<void> } {
  // MySQL 8 (caching_sha2_password) pede a chave pública do servidor sem TLS. Só aceitamos isso
  // quando a conexão é local (dentro da VPS ou pelo túnel SSH), onde não há rede para interceptar.
  const local = LOCAIS.has(new URL(url).hostname);
  const pool = createPool({
    uri: url,
    timezone: "Z",
    connectionLimit: 10,
    allowPublicKeyRetrieval: local,
  });
  const db = drizzle(pool, { schema, mode: "default" });
  return { db, fechar: () => pool.end() };
}
