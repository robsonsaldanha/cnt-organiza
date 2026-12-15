import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { usuario } from "../src/db/schema.js";
import { bancoDeTeste } from "./apoio/banco.js";

const banco = await bancoDeTeste();
afterAll(() => banco.fechar());
beforeEach(() => banco.limpar());

describe("schema", () => {
  it("migrações criam todas as tabelas", async () => {
    const [linhas] = (await banco.db.execute(
      sql`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()`,
    )) as unknown as [{ t: string }[]];
    const nomes = linhas.map((l) => l.t);
    for (const t of [
      "usuario",
      "familia",
      "membro",
      "visibilidade",
      "aviso",
      "sessao",
      "ativacao_dev",
      "auditoria",
      "categoria",
      "conta",
      "cartao_repasse",
      "lancamento",
      "conta_pagar",
      "sugestao",
    ]) {
      expect(nomes).toContain(t);
    }
  });

  it("email_hash é único", async () => {
    const base = {
      emailHash: "a".repeat(64),
      emailCifrado: Buffer.from("x"),
      nomeCifrado: Buffer.from("y"),
    };
    await banco.db.insert(usuario).values({ id: "00000000-0000-7000-8000-000000000001", ...base });
    await expect(
      banco.db.insert(usuario).values({ id: "00000000-0000-7000-8000-000000000002", ...base }),
    ).rejects.toThrow();
  });
});
