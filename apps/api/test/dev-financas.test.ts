import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria } from "../src/db/schema.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

describe("extras do dev e cabeçalhos", () => {
  it("/api/eu traz membroId em cada família", async () => {
    const c = await casal(amb);
    const eu = (
      await amb.app.inject({ method: "GET", url: "/api/eu", headers: auth(c.esposa.token) })
    ).json();
    expect(eu.familias).toEqual([
      { id: c.familiaId, nome: "Família a", papel: "adulto", membroId: c.esposa.membroId },
    ]);
  });

  it("GET /api/dev/familias lista famílias com membros (só dev, acesso auditado)", async () => {
    const c = await casal(amb);
    const r = await amb.app.inject({
      method: "GET",
      url: "/api/dev/familias",
      headers: auth(c.dev),
    });
    expect(r.statusCode).toBe(200);
    const lista = r.json();
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ id: c.familiaId, nome: "Família a" });
    expect(lista[0].membros).toHaveLength(2);
    expect(lista[0].membros[1]).toMatchObject({
      id: c.esposa.membroId,
      usuarioId: c.esposa.usuarioId,
      nome: "Esposa",
      email: "esposa-a@exemplo.test",
      papel: "adulto",
      senhaTemporaria: false,
    });
    const acessos = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(eq(auditoria.acao, "acesso_dev"), eq(auditoria.entidade, "familia")));
    expect(acessos.length).toBeGreaterThanOrEqual(1);
    expect(
      (await amb.app.inject({ method: "GET", url: "/api/dev/familias", headers: auth(c.admin) }))
        .statusCode,
    ).toBe(403);
  });

  it("lixeira mostra excluídos decifrados e o dev reativa", async () => {
    const c = await casal(amb);
    const l = (
      await c.adminApi.post("/lancamentos", {
        tipo: "despesa",
        valorCentavos: 777,
        data: "2026-12-01",
        descricao: "Sorvete",
      })
    ).json();
    await c.adminApi.del(`/lancamentos/${l.id}`);
    const r = await amb.app.inject({
      method: "GET",
      url: `/api/dev/lixeira?entidade=lancamento&familiaId=${c.familiaId}`,
      headers: auth(c.dev),
    });
    expect(r.statusCode).toBe(200);
    const corpo = r.json();
    expect(corpo).toMatchObject({ pagina: 1, temMais: false });
    expect(corpo.itens).toHaveLength(1);
    expect(corpo.itens[0]).toMatchObject({
      entidade: "lancamento",
      id: l.id,
      familiaId: c.familiaId,
      excluidoPor: expect.any(String),
      dados: { valorCentavos: 777, descricao: "Sorvete" },
    });
    const acesso = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(eq(auditoria.acao, "acesso_dev"), eq(auditoria.entidade, "lixeira")));
    expect(acesso[0]!.familiaId).toBe(c.familiaId);

    const re = await amb.app.inject({
      method: "POST",
      url: "/api/dev/reativar",
      headers: auth(c.dev),
      payload: { entidade: "lancamento", id: l.id },
    });
    expect(re.statusCode).toBe(200);
    expect((await c.adminApi.get("/lancamentos?mes=2026-12")).json()).toHaveLength(1);
    expect(
      (
        await amb.app.inject({
          method: "GET",
          url: "/api/dev/lixeira?entidade=lancamento",
          headers: auth(c.dev),
        })
      ).json().itens,
    ).toHaveLength(0);
    expect(
      (
        await amb.app.inject({
          method: "GET",
          url: "/api/dev/lixeira?entidade=lancamento",
          headers: auth(c.admin),
        })
      ).statusCode,
    ).toBe(403);
  });

  it("dev reseta a senha de um usuário: senha temporária nova e auditoria", async () => {
    const c = await casal(amb);
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/dev/usuarios/${c.esposa.usuarioId}/resetar-senha`,
      headers: auth(c.dev),
    });
    expect(r.statusCode).toBe(200);
    const { senhaTemporaria } = r.json();
    expect(senhaTemporaria).toEqual(expect.any(String));
    expect((await amb.login("esposa-a@exemplo.test")).statusCode).toBe(401);
    expect((await amb.login("esposa-a@exemplo.test", senhaTemporaria)).statusCode).toBe(200);
    const ev = await amb.banco.db
      .select()
      .from(auditoria)
      .where(
        and(eq(auditoria.acao, "resetar_senha"), eq(auditoria.entidadeId, c.esposa.usuarioId)),
      );
    expect(ev).toHaveLength(1);
    // A senha temporária vale na hora: o token antigo só serve para trocar a senha.
    expect((await c.esposaApi.get("/categorias")).statusCode).toBe(403);
    expect(
      (
        await amb.app.inject({
          method: "POST",
          url: `/api/dev/usuarios/${c.esposa.usuarioId}/resetar-senha`,
          headers: auth(c.admin),
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await amb.app.inject({
          method: "POST",
          url: "/api/dev/usuarios/00000000-0000-7000-8000-000000000000/resetar-senha",
          headers: auth(c.dev),
        })
      ).statusCode,
    ).toBe(404);
  });

  it("todas as respostas de /api saem com Cache-Control: no-store (inclusive erro)", async () => {
    const c = await casal(amb);
    const ok = await c.adminApi.get("/categorias");
    expect(ok.headers["cache-control"]).toBe("no-store");
    const saude = await amb.app.inject({ method: "GET", url: "/api/saude" });
    expect(saude.headers["cache-control"]).toBe("no-store");
    const erro = await amb.app.inject({ method: "GET", url: "/api/eu" });
    expect(erro.statusCode).toBe(401);
    expect(erro.headers["cache-control"]).toBe("no-store");
    const nada = await amb.app.inject({ method: "GET", url: "/api/nao-existe" });
    expect(nada.headers["cache-control"]).toBe("no-store");
  });
});
