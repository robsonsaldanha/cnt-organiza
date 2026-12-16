import { createCipheriv, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { COLUNAS_CIFRADAS, migrarCifra } from "../src/db/migrar-cifra.js";
import { chaveDoSistema, decifrar, desembrulharChave } from "../src/seguranca/cifra.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type Linha = Record<string, unknown> & { id: string; familia_id?: string | null };
const ler = async (q: string) =>
  ((await amb.banco.db.execute(sql.raw(q))) as unknown as [Linha[]])[0];

function v1(chave: Buffer, dado: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const corpo = Buffer.concat([c.update(dado), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), corpo]);
}

/** Volta o banco ao formato antigo: v1 sem AAD; chave da família embrulhada com a mestra pura;
 * avisos (mesmo de família) com a chave do sistema, como eram gravados antes. */
async function rebaixar(): Promise<number> {
  const mestra = amb.ctx.config.chaveMestra;
  const sistema = chaveDoSistema(mestra);
  const chaves = new Map<string, Buffer>();
  for (const f of await ler("SELECT id, chave_cifrada FROM familia")) {
    const chave = desembrulharChave(mestra, f.chave_cifrada as Buffer, f.id);
    chaves.set(f.id, chave);
    await amb.banco.db.execute(
      sql`UPDATE familia SET chave_cifrada = ${v1(mestra, chave)} WHERE id = ${f.id}`,
    );
  }
  let n = 0;
  for (const t of COLUNAS_CIFRADAS) {
    const fam =
      t.tabela === "usuario" ? [] : [t.tabela === "familia" ? "id AS familia_id" : "familia_id"];
    for (const l of await ler(
      `SELECT ${["id", ...fam, ...t.colunas].join(", ")} FROM \`${t.tabela}\``,
    )) {
      const atual = l.familia_id ? chaves.get(l.familia_id)! : sistema;
      const antiga = t.tabela === "aviso" ? sistema : atual;
      for (const coluna of t.colunas) {
        const dado = l[coluna] as Buffer | null;
        if (!dado) continue;
        const claro = Buffer.from(decifrar(atual, dado, { tabela: t.tabela, coluna, id: l.id }));
        await amb.banco.db.execute(
          sql`UPDATE ${sql.raw(`\`${t.tabela}\``)} SET ${sql.raw(`\`${coluna}\``)} = ${v1(antiga, claro)} WHERE id = ${l.id}`,
        );
        n++;
      }
    }
  }
  return n;
}

describe("migração da cifra para v2 (AAD)", () => {
  it("converte tudo do formato antigo e a API lê igual; segunda rodada não muda nada", async () => {
    const c = await casal(amb);
    const conta = (
      await c.adminApi.post("/contas", {
        nome: "Cartão",
        tipo: "cartao_credito",
        banco: "nubank",
        limiteCentavos: 100000,
        diaFechamento: 1,
        diaVencimento: 10,
      })
    ).json();
    await c.adminApi.put(`/contas/${conta.id}/repasses`, [
      { membroId: c.esposa.membroId, limiteCentavos: 100 },
    ]);
    await c.esposaApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 500,
      data: "2026-12-02",
      descricao: "Mercado",
      favorecido: "Super",
      contaId: conta.id,
    });
    await c.adminApi.post("/contas-pagar", { descricao: "Luz", vencimento: "2026-12-20" });
    await c.esposaApi.post("/sugestoes", {
      banco: "nubank",
      tipo: "despesa",
      valorCentavos: 4590,
      estabelecimento: "Padaria",
      dataHora: "2026-12-14T13:05:00-03:00",
    });

    const fotografar = async () => ({
      eu: (
        await amb.app.inject({ method: "GET", url: "/api/eu", headers: auth(c.esposa.token) })
      ).json(),
      avisos: (
        await amb.app.inject({ method: "GET", url: "/api/avisos", headers: auth(c.esposa.token) })
      ).json(),
      contas: (await c.adminApi.get("/contas?mes=2026-12")).json(),
      lancamentos: (await c.adminApi.get("/lancamentos?mes=2026-12")).json(),
      pagar: (await c.adminApi.get("/contas-pagar")).json(),
      sugestoes: (await c.esposaApi.get("/sugestoes")).json(),
      categorias: (await c.adminApi.get("/categorias")).json(),
      membros: (await c.adminApi.get("/membros")).json(),
      auditoria: (
        await amb.app.inject({
          method: "GET",
          url: `/api/dev/auditoria?familiaId=${c.familiaId}`,
          headers: auth(c.dev),
        })
      ).json().itens.length,
    });
    const antes = await fotografar();
    expect(antes.avisos.length).toBeGreaterThan(0); // limite do cartão estourado

    const rebaixados = await rebaixar();
    expect(rebaixados).toBeGreaterThan(20);
    // Formato antigo não é lido pela API.
    expect((await c.adminApi.get("/lancamentos?mes=2026-12")).statusCode).toBe(500);

    const mestra = amb.ctx.config.chaveMestra;
    const conferencia = await migrarCifra(amb.banco.db, mestra, { aplicar: false });
    expect(conferencia.migrados).toBe(rebaixados + conferencia.familias);
    expect((await c.adminApi.get("/lancamentos?mes=2026-12")).statusCode).toBe(500); // nada gravado

    const r = await migrarCifra(amb.banco.db, mestra, { aplicar: true });
    expect(r.migrados).toBe(conferencia.migrados);
    const depois = await fotografar();
    expect({ ...depois, auditoria: antes.auditoria }).toEqual(antes);

    const deNovo = await migrarCifra(amb.banco.db, mestra, { aplicar: true });
    expect(deNovo.migrados).toBe(0);
    // + linhas novas gravadas depois (o próprio acesso do dev à auditoria), já em v2.
    expect(deNovo.jaNoFormatoNovo).toBeGreaterThanOrEqual(r.migrados);
  });
});
