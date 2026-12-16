import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { mascararUrl } from "../src/app.js";
import { auditoria } from "../src/db/schema.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

describe("melhorias de segurança das fases 3 a 7", () => {
  it("conta a pagar já paga não aceita edição", async () => {
    const c = await casal(amb);
    const cp = (
      await c.adminApi.post("/contas-pagar", { descricao: "Luz", vencimento: "2026-12-12" })
    ).json();
    const pago = await c.adminApi.post(`/contas-pagar/${cp.id}/pagar`, {
      valorCentavos: 1000,
      data: "2026-12-11",
    });
    expect(pago.statusCode).toBe(200);
    const r = await c.adminApi.patch(`/contas-pagar/${cp.id}`, { descricao: "Outra" });
    expect(r.statusCode).toBe(409);
  });

  it("dev não reseta a senha de outra conta de suporte", async () => {
    const c = await casal(amb);
    await amb.usuarioPronto({ email: "outro-dev@exemplo.test", dev: true, nome: "Outro" });
    const outro = await amb.tokenDe("outro-dev@exemplo.test");
    const eu = await amb.app.inject({ method: "GET", url: "/api/eu", headers: auth(outro) });
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/dev/usuarios/${eu.json().id}/resetar-senha`,
      headers: auth(c.dev),
    });
    expect(r.statusCode).toBe(403);
  });

  it("lixeira sem família registra o acesso em cada família listada", async () => {
    const a = await casal(amb, "a");
    const b = await casal(amb, "b");
    for (const x of [a, b]) {
      const l = (
        await x.adminApi.post("/lancamentos", {
          tipo: "despesa",
          valorCentavos: 100,
          data: "2026-12-01",
          descricao: "Teste",
        })
      ).json();
      expect((await x.adminApi.del(`/lancamentos/${l.id}`)).statusCode).toBe(204);
    }
    const r = await amb.app.inject({
      method: "GET",
      url: "/api/dev/lixeira?entidade=lancamento",
      headers: auth(a.dev),
    });
    expect(r.statusCode).toBe(200);
    const acessos = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(eq(auditoria.acao, "acesso_dev"), eq(auditoria.entidade, "lixeira")));
    const familias = acessos.map((x) => x.familiaId);
    expect(familias).toContain(a.familiaId);
    expect(familias).toContain(b.familiaId);
    expect(familias).toContain(null);
  });

  it("token do link do APK não vai para o log", () => {
    expect(mascararUrl("/api/app/android/baixar?t=abc.def")).toBe("/api/app/android/baixar?t=***");
    expect(mascararUrl("/x?a=1&token=seg&b=2")).toBe("/x?a=1&token=***&b=2");
    expect(mascararUrl("/api/eu")).toBe("/api/eu");
  });

  it("lançamento da família em conta que a pessoa não vê esconde a conta", async () => {
    const c = await casal(amb);
    const minha = (
      await c.adminApi.post("/contas", { nome: "Minha", tipo: "corrente", banco: "caixa" })
    ).json();
    await c.adminApi.post("/lancamentos", {
      tipo: "despesa",
      valorCentavos: 500,
      data: "2026-12-02",
      descricao: "Mercado",
      escopo: "familia",
      contaId: minha.id,
    });
    const lista = (await c.esposaApi.get("/lancamentos?mes=2026-12")).json();
    expect(lista).toHaveLength(1);
    expect(lista[0].contaId).toBeNull();
    expect((await c.esposaApi.get(`/lancamentos?mes=2026-12&contaId=${minha.id}`)).statusCode).toBe(
      400,
    );
    expect((await c.adminApi.get("/lancamentos?mes=2026-12")).json()[0].contaId).toBe(minha.id);
  });

  it("sugestão numa conta conjunta excluída deixa de aparecer para os outros", async () => {
    const c = await casal(amb);
    const conj = (
      await c.adminApi.post("/contas", {
        nome: "Conjunta",
        tipo: "corrente",
        banco: "nubank",
        conjunta: true,
      })
    ).json();
    await c.adminApi.post("/sugestoes", {
      banco: "nubank",
      tipo: "despesa",
      valorCentavos: 4590,
      estabelecimento: "Padaria",
      dataHora: "2026-12-14T13:05:00-03:00",
      contaId: conj.id,
    });
    expect((await c.esposaApi.get("/sugestoes")).json()).toHaveLength(1);
    expect((await c.adminApi.del(`/contas/${conj.id}`)).statusCode).toBe(204);
    expect((await c.esposaApi.get("/sugestoes")).json()).toHaveLength(0);
  });
});
