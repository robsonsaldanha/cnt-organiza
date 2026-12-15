import { migrate } from "drizzle-orm/mysql2/migrator";
import { fileURLToPath } from "node:url";
import type { Db } from "./cliente.js";

export const PASTA_MIGRACOES = fileURLToPath(new URL("../../drizzle", import.meta.url));

export function aplicarMigracoes(db: Db): Promise<void> {
  return migrate(db, { migrationsFolder: PASTA_MIGRACOES });
}
