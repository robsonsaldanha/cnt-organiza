import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { cadastrarAdulto, cenarioFamilia } from "./apoio/familia.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

describe("rotas do dev", () => {
  it("não-dev recebe 403 em auditoria e reativar", async () => {
    const c = await cenarioFamilia(amb);
    expect(
      (await amb.app.inject({ method: "GET", url: "/api/dev/auditoria", headers: auth(c.admin) }))
        .statusCode,
    ).toBe(403);
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/dev/reativar",
      headers: auth(c.admin),
      payload: { entidade: "membro", id: "00000000-0000-7000-8000-000000000000" },
    });
    expect(r.statusCode).toBe(403);
  });

  it("auditoria filtra por família e ação e devolve antes/depois legíveis", async () => {
    const c = await cenarioFamilia(amb);
    await cadastrarAdulto(amb, c.familiaId, c.admin, "esposa@exemplo.test", "Esposa");
    const r = await amb.app.inject({
      method: "GET",
      url: `/api/dev/auditoria?familiaId=${c.familiaId}&acao=incluir`,
      headers: auth(c.dev),
    });
    expect(r.statusCode).toBe(200);
    const { itens } = r.json();
    expect(itens.length).toBeGreaterThanOrEqual(2);
    expect(
      itens.every(
        (i: { acao: string; familiaId: string }) =>
          i.acao === "incluir" && i.familiaId === c.familiaId,
      ),
    ).toBe(true);
    expect(JSON.stringify(itens)).toContain("Esposa");
  });

  it("paginação de 50 com temMais", async () => {
    const c = await cenarioFamilia(amb);
    for (let i = 0; i < 55; i++) {
      await amb.app.inject({
        method: "GET",
        url: `/api/familias/${c.familiaId}/membros`,
        headers: auth(c.dev),
      });
    }
    const p1 = (
      await amb.app.inject({
        method: "GET",
        url: "/api/dev/auditoria?acao=acesso_dev",
        headers: auth(c.dev),
      })
    ).json();
    expect(p1.itens).toHaveLength(50);
    expect(p1.temMais).toBe(true);
    const p2 = (
      await amb.app.inject({
        method: "GET",
        url: "/api/dev/auditoria?acao=acesso_dev&pagina=2",
        headers: auth(c.dev),
      })
    ).json();
    expect(p2.itens.length).toBeGreaterThanOrEqual(5);
  });

  it("dev reativa membro excluído e ele volta à lista", async () => {
    const c = await cenarioFamilia(amb);
    const adulto = await cadastrarAdulto(amb, c.familiaId, c.admin, "esposa@exemplo.test");
    await amb.app.inject({
      method: "DELETE",
      url: `/api/familias/${c.familiaId}/membros/${adulto.membroId}`,
      headers: auth(c.admin),
    });
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/dev/reativar",
      headers: auth(c.dev),
      payload: { entidade: "membro", id: adulto.membroId },
    });
    expect(r.statusCode).toBe(200);
    const lista = (
      await amb.app.inject({
        method: "GET",
        url: `/api/familias/${c.familiaId}/membros`,
        headers: auth(c.admin),
      })
    ).json();
    expect(lista).toHaveLength(2);
  });
});
