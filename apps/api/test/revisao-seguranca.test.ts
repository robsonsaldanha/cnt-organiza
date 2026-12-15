import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, familia, usuario } from "../src/db/schema.js";
import { gerarAtivacao } from "../src/modulos/dev/ativacao.js";
import { podeVer } from "../src/modulos/familias/visibilidade.js";
import { ambienteDeTeste, auth, SENHA_BOA } from "./apoio/app.js";
import { cadastrarAdulto, cenarioFamilia } from "./apoio/familia.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

const EMAIL = "pessoa@exemplo.test";
const renovar = (refresh: string) =>
  amb.app.inject({ method: "POST", url: "/api/auth/renovar", payload: { refresh } });

describe("achados da revisão de segurança", () => {
  it("trocar senha recusa a nova igual à atual", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const token = await amb.tokenDe(EMAIL);
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/auth/trocar-senha",
      headers: auth(token),
      payload: { senhaAtual: SENHA_BOA, senhaNova: SENHA_BOA },
    });
    expect(r.statusCode).toBe(400);
  });

  it("conta bloqueada com senha errada responde igual a e-mail inexistente", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    for (let i = 0; i < 5; i++) await amb.login(EMAIL, "errada-errada");
    const bloqueadaErrada = await amb.login(EMAIL, "errada-errada");
    const inexistente = await amb.login("ninguem@exemplo.test", "errada-errada");
    expect(bloqueadaErrada.statusCode).toBe(401);
    expect(bloqueadaErrada.json()).toEqual(inexistente.json());
    expect((await amb.login(EMAIL)).statusCode).toBe(423);
  });

  it("tentativas erradas em paralelo também bloqueiam", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    await Promise.all(Array.from({ length: 8 }, () => amb.login(EMAIL, "errada-errada")));
    expect((await amb.login(EMAIL)).statusCode).toBe(423);
  });

  it("X-Forwarded-For forjado não escapa do limite de tentativas", async () => {
    let ultimo = 0;
    for (let i = 0; i < 11; i++) {
      const r = await amb.app.inject({
        method: "POST",
        url: "/api/auth/login",
        remoteAddress: "203.0.113.7",
        headers: { "x-forwarded-for": `198.51.100.${i}` },
        payload: { email: "x@exemplo.test", senha: "xxxxxxxxxx" },
      });
      ultimo = r.statusCode;
    }
    expect(ultimo).toBe(429);
  });

  it("refresh revogado (sair) não derruba as outras sessões", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const a = (await amb.login(EMAIL)).json().refresh;
    const b = (await amb.login(EMAIL)).json().refresh;
    await amb.app.inject({ method: "POST", url: "/api/auth/sair", payload: { refresh: a } });
    expect((await renovar(a)).statusCode).toBe(401);
    expect((await renovar(b)).statusCode).toBe(200);
  });

  it("reativar o dev derruba as sessões antigas", async () => {
    await amb.app.inject({
      method: "POST",
      url: "/api/dev/ativar",
      payload: { codigo: await gerarAtivacao(amb.ctx), senha: "senha-do-dev-123" },
    });
    const { refresh } = (await amb.login(amb.ctx.config.devEmail, "senha-do-dev-123")).json();
    await amb.app.inject({
      method: "POST",
      url: "/api/dev/ativar",
      payload: { codigo: await gerarAtivacao(amb.ctx), senha: "outra-senha-dev-456" },
    });
    expect((await renovar(refresh)).statusCode).toBe(401);
  });

  it("ativação recusa DEV_EMAIL que já é conta comum", async () => {
    await amb.usuarioPronto({ email: amb.ctx.config.devEmail });
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/dev/ativar",
      payload: { codigo: await gerarAtivacao(amb.ctx), senha: "senha-do-dev-123" },
    });
    expect(r.statusCode).toBe(409);
  });

  it("e-mail duplicado vindo do banco vira 409 e não vaza detalhes", async () => {
    amb.app.get("/api/teste-duplicado", async () => {
      throw Object.assign(new Error("Failed query: insert ... params: $argon2id$segredo"), {
        cause: { code: "ER_DUP_ENTRY" },
      });
    });
    const r = await amb.app.inject({ method: "GET", url: "/api/teste-duplicado" });
    expect(r.statusCode).toBe(409);
    expect(r.body).not.toContain("argon2");
  });

  it("criar família com e-mail de admin já usado não deixa família órfã", async () => {
    const c = await cenarioFamilia(amb);
    const antes = (await amb.banco.db.select().from(familia)).length;
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/dev/familias",
      headers: auth(c.dev),
      payload: { nome: "Outra", admin: { nome: "Repetido", email: "admin-a@exemplo.test" } },
    });
    expect(r.statusCode).toBe(409);
    expect((await amb.banco.db.select().from(familia)).length).toBe(antes);
  });

  it("renovar recusa senha temporária expirada", async () => {
    const id = await amb.usuarioPronto({ email: EMAIL });
    const { refresh } = (await amb.login(EMAIL)).json();
    await amb.banco.db
      .update(usuario)
      .set({ senhaTemporaria: true, senhaExpiraEm: new Date(Date.now() - 1000) })
      .where(eq(usuario.id, id));
    expect((await renovar(refresh)).statusCode).toBe(401);
  });

  it("membro excluído deixa de ver por par de visibilidade", async () => {
    const c = await cenarioFamilia(amb);
    const a = await cadastrarAdulto(amb, c.familiaId, c.admin, "a@exemplo.test", "A");
    const b = await cadastrarAdulto(amb, c.familiaId, c.admin, "b@exemplo.test", "B");
    await amb.app.inject({
      method: "PUT",
      url: `/api/familias/${c.familiaId}/visibilidade`,
      headers: auth(c.admin),
      payload: { quemVe: a.membroId, quemEVisto: b.membroId, permitido: true },
    });
    await amb.app.inject({
      method: "DELETE",
      url: `/api/familias/${c.familiaId}/membros/${a.membroId}`,
      headers: auth(c.admin),
    });
    expect(await podeVer(amb.ctx.db, c.familiaId, a.membroId, b.membroId)).toBe(false);
    const pares = (
      await amb.app.inject({
        method: "GET",
        url: `/api/familias/${c.familiaId}/visibilidade`,
        headers: auth(c.admin),
      })
    ).json();
    expect(pares).toEqual([]);
  });

  it("usuário excluído não aparece na lista de membros", async () => {
    const c = await cenarioFamilia(amb);
    const a = await cadastrarAdulto(amb, c.familiaId, c.admin, "a@exemplo.test", "A");
    await amb.banco.db
      .update(usuario)
      .set({ excluidoEm: new Date() })
      .where(eq(usuario.id, a.usuarioId));
    const lista = (
      await amb.app.inject({
        method: "GET",
        url: `/api/familias/${c.familiaId}/membros`,
        headers: auth(c.admin),
      })
    ).json();
    expect(lista).toHaveLength(1);
  });

  it("consultar a auditoria também é auditado", async () => {
    const c = await cenarioFamilia(amb);
    await amb.app.inject({ method: "GET", url: "/api/dev/auditoria", headers: auth(c.dev) });
    const linhas = await amb.banco.db
      .select()
      .from(auditoria)
      .where(eq(auditoria.entidade, "auditoria"));
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.acao).toBe("acesso_dev");
  });
});
