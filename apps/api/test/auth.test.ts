import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, usuario } from "../src/db/schema.js";
import { ambienteDeTeste, auth, SENHA_BOA } from "./apoio/app.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

const EMAIL = "pessoa@exemplo.test";

describe("login e sessões", () => {
  it("login com senha certa devolve tokens", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const r = await amb.login(EMAIL);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ trocaSenha: false });
    expect(typeof r.json().acesso).toBe("string");
    expect(typeof r.json().refresh).toBe("string");
  });

  it("login ignora caixa e espaços", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    expect((await amb.login("  PESSOA@Exemplo.TEST ")).statusCode).toBe(200);
  });

  it("e-mail inexistente e senha errada dão a mesma resposta 401", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const a = await amb.login("ninguem@exemplo.test");
    const b = await amb.login(EMAIL, "senha-errada-xyz");
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json()).toEqual(b.json());
  });

  it("5 falhas bloqueiam por 15 minutos e login certo depois do prazo funciona", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const t0 = new Date("2026-12-15T12:00:00Z");
    amb.fixarRelogio(t0);
    for (let i = 0; i < 5; i++) await amb.login(EMAIL, "errada-errada");
    const bloqueado = await amb.login(EMAIL);
    expect(bloqueado.statusCode).toBe(423);
    expect(bloqueado.json().erro.codigo).toBe("conta_bloqueada");
    amb.fixarRelogio(new Date(t0.getTime() + 16 * 60_000));
    expect((await amb.login(EMAIL)).statusCode).toBe(200);
  });

  it("senha temporária expirada responde senha_expirada", async () => {
    const id = await amb.usuarioPronto({ email: EMAIL });
    await amb.banco.db
      .update(usuario)
      .set({ senhaTemporaria: true, senhaExpiraEm: new Date(Date.now() - 1000) })
      .where(eq(usuario.id, id));
    const r = await amb.login(EMAIL);
    expect(r.statusCode).toBe(401);
    expect(r.json().erro.codigo).toBe("senha_expirada");
  });

  it("bloqueia rotas até trocar senha", async () => {
    const id = await amb.usuarioPronto({ email: EMAIL });
    await amb.banco.db
      .update(usuario)
      .set({ senhaTemporaria: true, senhaExpiraEm: new Date(Date.now() + 3600_000) })
      .where(eq(usuario.id, id));
    const login = await amb.login(EMAIL);
    expect(login.json().trocaSenha).toBe(true);
    const token = login.json().acesso;
    const bloqueada = await amb.app.inject({
      method: "GET",
      url: "/api/avisos",
      headers: auth(token),
    });
    expect(bloqueada.statusCode).toBe(403);
    expect(bloqueada.json().erro.codigo).toBe("troca_senha_obrigatoria");
    const eu = await amb.app.inject({ method: "GET", url: "/api/eu", headers: auth(token) });
    expect(eu.statusCode).toBe(200);
    expect(eu.json().trocaSenha).toBe(true);
    const troca = await amb.app.inject({
      method: "POST",
      url: "/api/auth/trocar-senha",
      headers: auth(token),
      payload: { senhaAtual: SENHA_BOA, senhaNova: "nova-senha-456" },
    });
    expect(troca.statusCode).toBe(200);
    const liberada = await amb.app.inject({
      method: "GET",
      url: "/api/avisos",
      headers: auth(troca.json().acesso),
    });
    expect(liberada.statusCode).toBe(200);
  });

  it("trocar senha exige senha atual correta", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const token = await amb.tokenDe(EMAIL);
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/auth/trocar-senha",
      headers: auth(token),
      payload: { senhaAtual: "errada-errada", senhaNova: "nova-senha-456" },
    });
    expect(r.statusCode).toBe(401);
  });

  it("renovar gira o refresh", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const { refresh } = (await amb.login(EMAIL)).json();
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/auth/renovar",
      payload: { refresh },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().refresh).not.toBe(refresh);
  });

  it("reuso de refresh revoga todas as sessões", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const { refresh } = (await amb.login(EMAIL)).json();
    const novo = (
      await amb.app.inject({ method: "POST", url: "/api/auth/renovar", payload: { refresh } })
    ).json().refresh;
    const reuso = await amb.app.inject({
      method: "POST",
      url: "/api/auth/renovar",
      payload: { refresh },
    });
    expect(reuso.statusCode).toBe(401);
    const legitimo = await amb.app.inject({
      method: "POST",
      url: "/api/auth/renovar",
      payload: { refresh: novo },
    });
    expect(legitimo.statusCode).toBe(401);
  });

  it("sair revoga o refresh", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const { refresh } = (await amb.login(EMAIL)).json();
    expect(
      (await amb.app.inject({ method: "POST", url: "/api/auth/sair", payload: { refresh } }))
        .statusCode,
    ).toBe(204);
    expect(
      (await amb.app.inject({ method: "POST", url: "/api/auth/renovar", payload: { refresh } }))
        .statusCode,
    ).toBe(401);
  });

  it("token expirado responde 401 nao_autenticado", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const token = await amb.tokenDe(EMAIL);
    amb.fixarRelogio(new Date(Date.now() + 16 * 60_000));
    const r = await amb.app.inject({ method: "GET", url: "/api/eu", headers: auth(token) });
    expect(r.statusCode).toBe(401);
    expect(r.json().erro.codigo).toBe("nao_autenticado");
  });

  it("login e falha de login são auditados sem senha", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    await amb.login(EMAIL);
    await amb.login(EMAIL, "senha-errada-xyz");
    const linhas = await amb.banco.db.select().from(auditoria);
    const acoes = linhas.map((l) => l.acao).sort();
    expect(acoes).toEqual(["login", "login_falhou"]);
    expect(JSON.stringify(linhas)).not.toContain(SENHA_BOA);
  });

  it("/api/eu devolve nome e e-mail decifrados", async () => {
    await amb.usuarioPronto({ email: EMAIL, nome: "Fulana de Tal" });
    const token = await amb.tokenDe(EMAIL);
    const eu = (
      await amb.app.inject({ method: "GET", url: "/api/eu", headers: auth(token) })
    ).json();
    expect(eu).toMatchObject({
      nome: "Fulana de Tal",
      email: EMAIL,
      eDev: false,
      trocaSenha: false,
      familias: [],
    });
  });
});
