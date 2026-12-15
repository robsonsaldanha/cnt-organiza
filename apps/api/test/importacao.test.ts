import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, contaPagar, lancamento, usuario } from "../src/db/schema.js";
import { importarPlanilha } from "../src/modulos/financas/importacao.js";
import { auth, ambienteDeTeste } from "./apoio/app.js";
import { cadastrarAdulto, cenarioFamilia } from "./apoio/familia.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

async function devId() {
  const [d] = await amb.banco.db
    .select({ id: usuario.id })
    .from(usuario)
    .where(eq(usuario.eDev, true));
  return d!.id;
}

const linha = (o: Record<string, unknown> = {}) => ({
  vencimento: "2026-11-10",
  descricao: "Internet",
  categoria: "Contas da casa",
  favorecido: null,
  valorCentavos: 9990,
  pagoPor: "Admin",
  metodo: "boleto",
  paga: true,
  ...o,
});

describe("importação da planilha", () => {
  it("prévia não grava nada e mapeia pessoas pelo primeiro nome", async () => {
    const { familiaId, admin } = await cenarioFamilia(amb);
    await cadastrarAdulto(amb, familiaId, admin, "outra@exemplo.test", "Outra Pessoa");
    const p = await importarPlanilha(amb.ctx, {
      familiaId,
      autorId: await devId(),
      gravar: false,
      linhas: [
        linha(),
        linha({ pagoPor: "Outra", paga: false, valorCentavos: null, categoria: "Pets" }),
      ],
    });
    expect(p).toMatchObject({
      linhas: 2,
      pagas: 1,
      abertas: 1,
      semValor: 1,
      totalPagoCentavos: 9990,
    });
    expect(p.categoriasNovas).toEqual(["Pets"]);
    expect(Object.keys(p.pessoas)).toEqual(["Admin", "Outra"]);
    const n = await amb.banco.db
      .select()
      .from(contaPagar)
      .where(eq(contaPagar.familiaId, familiaId));
    expect(n).toHaveLength(0);
  });

  it("grava contas a pagar, lançamentos das pagas, parcelas agrupadas; recusa segunda vez", async () => {
    const { familiaId, admin } = await cenarioFamilia(amb);
    const linhas = [
      linha(),
      linha({
        descricao: "Aluguel",
        paga: false,
        vencimento: "2027-01-05",
        categoria: "Casa",
        valorCentavos: 150000,
      }),
      linha({
        descricao: "Empréstimo",
        favorecido: "Banco X",
        categoria: "Empréstimos",
        parcelaNumero: 1,
        parcelaTotal: 2,
        valorCentavos: 5000,
      }),
      linha({
        descricao: "Empréstimo",
        favorecido: "Banco X",
        categoria: "Empréstimos",
        parcelaNumero: 2,
        parcelaTotal: 2,
        valorCentavos: 5000,
        paga: false,
        vencimento: "2026-12-10",
      }),
      linha({ descricao: "Cartão", paga: true, valorCentavos: null }),
    ];
    await importarPlanilha(amb.ctx, { familiaId, gravar: true, linhas, autorId: await devId() });

    const cps = await amb.banco.db
      .select()
      .from(contaPagar)
      .where(eq(contaPagar.familiaId, familiaId));
    expect(cps).toHaveLength(5);
    const lancs = await amb.banco.db
      .select()
      .from(lancamento)
      .where(and(eq(lancamento.familiaId, familiaId), eq(lancamento.origem, "importacao")));
    expect(lancs).toHaveLength(2); // pagas com valor
    const parcelas = cps.filter((c) => c.parcelaTotal === 2);
    expect(new Set(parcelas.map((c) => c.grupoId)).size).toBe(1);

    // A API enxerga: em aberto de dezembro aparece, resumo de novembro soma as pagas.
    const r = await amb.app.inject({
      method: "GET",
      url: `/api/familias/${familiaId}/resumo?mes=2026-11`,
      headers: auth(admin),
    });
    expect(r.json().familia.saidasCentavos).toBe(9990 + 5000);
    const dez = await amb.app.inject({
      method: "GET",
      url: `/api/familias/${familiaId}/contas-pagar?mes=2026-12`,
      headers: auth(admin),
    });
    expect(dez.json()).toHaveLength(1);

    await expect(
      importarPlanilha(amb.ctx, { familiaId, gravar: true, linhas, autorId: await devId() }),
    ).rejects.toThrow(/já tem dados importados/);
  });

  it("recusa pessoa que não é membro", async () => {
    const { familiaId } = await cenarioFamilia(amb);
    await expect(
      importarPlanilha(amb.ctx, {
        familiaId,
        gravar: false,
        autorId: await devId(),
        linhas: [linha({ pagoPor: "Fulano" })],
      }),
    ).rejects.toThrow(/não é membro/);
  });

  it("só contas em aberto também não importa duas vezes; autor é a conta de suporte", async () => {
    const { familiaId, adminId } = await cenarioFamilia(amb);
    const linhas = [linha({ paga: false }), linha({ paga: false, valorCentavos: null })];
    const autorId = await devId();
    await importarPlanilha(amb.ctx, { familiaId, gravar: true, linhas, autorId });
    await expect(
      importarPlanilha(amb.ctx, { familiaId, gravar: true, linhas, autorId }),
    ).rejects.toThrow(/já tem dados importados/);
    const [a] = await amb.banco.db
      .select()
      .from(auditoria)
      .where(eq(auditoria.entidade, "importacao"));
    expect(a!.usuarioId).toBe(autorId);
    const cps = await amb.banco.db
      .select()
      .from(contaPagar)
      .where(eq(contaPagar.familiaId, familiaId));
    expect(cps.every((x) => x.criadoPor === autorId)).toBe(true);
    await expect(
      importarPlanilha(amb.ctx, { familiaId, gravar: false, linhas, autorId: adminId }),
    ).rejects.toThrow(/suporte/);
  });
});
