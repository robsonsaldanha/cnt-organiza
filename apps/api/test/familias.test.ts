import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, usuario } from "../src/db/schema.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { cadastrarAdulto, cenarioFamilia } from "./apoio/familia.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

const membros = (fid: string, token: string) =>
  amb.app.inject({ method: "GET", url: `/api/familias/${fid}/membros`, headers: auth(token) });

describe("famílias e membros", () => {
  it("dev cria família com admin e senha temporária", async () => {
    const c = await cenarioFamilia(amb);
    expect(c.senhaTemporaria).toHaveLength(12);
    const lista = (await membros(c.familiaId, c.admin)).json();
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({
      nome: "Admin a",
      email: "admin-a@exemplo.test",
      papel: "admin_familia",
    });
  });

  it("não-dev não cria família (403)", async () => {
    const c = await cenarioFamilia(amb);
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/dev/familias",
      headers: auth(c.admin),
      payload: { nome: "X", admin: { nome: "Y", email: "y@exemplo.test" } },
    });
    expect(r.statusCode).toBe(403);
  });

  it("admin cadastra adulto e recebe senha temporária", async () => {
    const c = await cenarioFamilia(amb);
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/familias/${c.familiaId}/membros`,
      headers: auth(c.admin),
      payload: { nome: "Esposa", email: "esposa@exemplo.test", papel: "adulto" },
    });
    expect(r.statusCode).toBe(201);
    expect(r.json().senhaTemporaria).toHaveLength(12);
    const login = await amb.login("esposa@exemplo.test", r.json().senhaTemporaria);
    expect(login.json().trocaSenha).toBe(true);
  });

  it("não duplica membro por variação de e-mail", async () => {
    const c = await cenarioFamilia(amb);
    await cadastrarAdulto(amb, c.familiaId, c.admin, "esposa@exemplo.test");
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/familias/${c.familiaId}/membros`,
      headers: auth(c.admin),
      payload: { nome: "De novo", email: "  ESPOSA@exemplo.test ", papel: "adulto" },
    });
    expect(r.statusCode).toBe(409);
  });

  it("nega acesso a outra família", async () => {
    const a = await cenarioFamilia(amb, "a");
    const b = await cenarioFamilia(amb, "b");
    const alvoB = (await membros(b.familiaId, b.admin)).json()[0].id;
    const tentativas = [
      membros(b.familiaId, a.admin),
      amb.app.inject({
        method: "POST",
        url: `/api/familias/${b.familiaId}/membros`,
        headers: auth(a.admin),
        payload: { nome: "Intruso", email: "intruso@exemplo.test", papel: "adulto" },
      }),
      amb.app.inject({
        method: "POST",
        url: `/api/familias/${b.familiaId}/membros/${alvoB}/resetar-senha`,
        headers: auth(a.admin),
      }),
      amb.app.inject({
        method: "DELETE",
        url: `/api/familias/${b.familiaId}/membros/${alvoB}`,
        headers: auth(a.admin),
      }),
      // membro da família B acessado pela rota da família A também é recusado
      amb.app.inject({
        method: "POST",
        url: `/api/familias/${a.familiaId}/membros/${alvoB}/resetar-senha`,
        headers: auth(a.admin),
      }),
    ];
    const respostas = await Promise.all(tentativas);
    for (const r of respostas) expect([403, 404]).toContain(r.statusCode);
    expect(respostas[0]!.statusCode).toBe(403);
  });

  it("família inexistente responde 403", async () => {
    const c = await cenarioFamilia(amb);
    expect((await membros("00000000-0000-7000-8000-000000000000", c.admin)).statusCode).toBe(403);
  });

  it("adulto não cadastra membro (403)", async () => {
    const c = await cenarioFamilia(amb);
    const adulto = await cadastrarAdulto(amb, c.familiaId, c.admin, "esposa@exemplo.test");
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/familias/${c.familiaId}/membros`,
      headers: auth(adulto.token),
      payload: { nome: "Outro", email: "outro@exemplo.test", papel: "adulto" },
    });
    expect(r.statusCode).toBe(403);
  });

  it("resetar senha gera temporária nova, marca troca obrigatória e derruba sessões", async () => {
    const c = await cenarioFamilia(amb);
    const adulto = await cadastrarAdulto(amb, c.familiaId, c.admin, "esposa@exemplo.test");
    const { refresh } = (await amb.login("esposa@exemplo.test")).json();
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/familias/${c.familiaId}/membros/${adulto.membroId}/resetar-senha`,
      headers: auth(c.admin),
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().senhaTemporaria).toHaveLength(12);
    expect(
      (await amb.app.inject({ method: "POST", url: "/api/auth/renovar", payload: { refresh } }))
        .statusCode,
    ).toBe(401);
    const antigo = await amb.app.inject({
      method: "GET",
      url: "/api/avisos",
      headers: auth(adulto.token),
    });
    expect(antigo.json().erro.codigo).toBe("troca_senha_obrigatoria");
    expect(
      (await amb.login("esposa@exemplo.test", r.json().senhaTemporaria)).json().trocaSenha,
    ).toBe(true);
  });

  it("excluir membro é lógico e ele some da lista", async () => {
    const c = await cenarioFamilia(amb);
    const adulto = await cadastrarAdulto(amb, c.familiaId, c.admin, "esposa@exemplo.test");
    const r = await amb.app.inject({
      method: "DELETE",
      url: `/api/familias/${c.familiaId}/membros/${adulto.membroId}`,
      headers: auth(c.admin),
    });
    expect(r.statusCode).toBe(204);
    expect((await membros(c.familiaId, c.admin)).json()).toHaveLength(1);
    const [{ n }] = (
      (await amb.banco.db.execute(sql`SELECT COUNT(*) AS n FROM membro`)) as unknown as [
        [{ n: number }],
      ]
    )[0];
    expect(Number(n)).toBe(2);
  });

  it("admin não exclui a si mesmo", async () => {
    const c = await cenarioFamilia(amb);
    const eu = (await membros(c.familiaId, c.admin)).json()[0].id;
    const r = await amb.app.inject({
      method: "DELETE",
      url: `/api/familias/${c.familiaId}/membros/${eu}`,
      headers: auth(c.admin),
    });
    expect(r.statusCode).toBe(409);
  });

  it("acesso do dev a família é auditado como acesso_dev", async () => {
    const c = await cenarioFamilia(amb);
    expect((await membros(c.familiaId, c.dev)).statusCode).toBe(200);
    const linhas = await amb.banco.db
      .select()
      .from(auditoria)
      .where(and(eq(auditoria.acao, "acesso_dev"), eq(auditoria.familiaId, c.familiaId)));
    expect(linhas.length).toBeGreaterThanOrEqual(1);
  });

  it("nome e e-mail ficam cifrados no banco", async () => {
    await cenarioFamilia(amb);
    const linhas = await amb.banco.db.select().from(usuario);
    const bruto = linhas
      .map((l) => l.nomeCifrado.toString("latin1") + l.emailCifrado.toString("latin1"))
      .join("|");
    expect(bruto).not.toContain("Admin a");
    expect(bruto).not.toContain("admin-a@exemplo.test");
  });

  it("papel dependente ainda não é aceito (400)", async () => {
    const c = await cenarioFamilia(amb);
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/familias/${c.familiaId}/membros`,
      headers: auth(c.admin),
      payload: { nome: "Filho", email: "filho@exemplo.test", papel: "dependente" },
    });
    expect(r.statusCode).toBe(400);
  });
});
