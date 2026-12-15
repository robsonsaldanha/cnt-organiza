import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, visibilidade } from "../src/db/schema.js";
import { podeVer } from "../src/modulos/familias/visibilidade.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { cadastrarAdulto, cenarioFamilia } from "./apoio/familia.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

async function cenario() {
  const c = await cenarioFamilia(amb);
  const adminMembro = (
    await amb.app.inject({
      method: "GET",
      url: `/api/familias/${c.familiaId}/membros`,
      headers: auth(c.admin),
    })
  ).json()[0].id;
  const b = await cadastrarAdulto(amb, c.familiaId, c.admin, "esposa@exemplo.test", "Esposa");
  return { ...c, a: adminMembro, b };
}

const alterar = (
  fid: string,
  token: string,
  quemVe: string,
  quemEVisto: string,
  permitido: boolean,
) =>
  amb.app.inject({
    method: "PUT",
    url: `/api/familias/${fid}/visibilidade`,
    headers: auth(token),
    payload: { quemVe, quemEVisto, permitido },
  });

describe("visibilidade A vê B", () => {
  it("por padrão adulto não vê individuais de outro adulto", async () => {
    const c = await cenario();
    expect(await podeVer(amb.ctx.db, c.familiaId, c.a, c.b.membroId)).toBe(false);
    expect(await podeVer(amb.ctx.db, c.familiaId, c.a, c.a)).toBe(true);
  });

  it("admin liga A vê B e só essa direção passa a valer", async () => {
    const c = await cenario();
    expect((await alterar(c.familiaId, c.admin, c.a, c.b.membroId, true)).statusCode).toBe(200);
    expect(await podeVer(amb.ctx.db, c.familiaId, c.a, c.b.membroId)).toBe(true);
    expect(await podeVer(amb.ctx.db, c.familiaId, c.b.membroId, c.a)).toBe(false);
    const lista = (
      await amb.app.inject({
        method: "GET",
        url: `/api/familias/${c.familiaId}/visibilidade`,
        headers: auth(c.admin),
      })
    ).json();
    expect(lista).toEqual([{ quemVe: c.a, quemEVisto: c.b.membroId }]);
  });

  it("desligar volta a false e a linha continua no banco (excluída)", async () => {
    const c = await cenario();
    await alterar(c.familiaId, c.admin, c.a, c.b.membroId, true);
    await alterar(c.familiaId, c.admin, c.a, c.b.membroId, false);
    expect(await podeVer(amb.ctx.db, c.familiaId, c.a, c.b.membroId)).toBe(false);
    const linhas = await amb.banco.db.select().from(visibilidade);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.excluidoEm).toBeInstanceOf(Date);
  });

  it("ligar de novo reativa", async () => {
    const c = await cenario();
    await alterar(c.familiaId, c.admin, c.a, c.b.membroId, true);
    await alterar(c.familiaId, c.admin, c.a, c.b.membroId, false);
    await alterar(c.familiaId, c.admin, c.a, c.b.membroId, true);
    expect(await podeVer(amb.ctx.db, c.familiaId, c.a, c.b.membroId)).toBe(true);
    expect(await amb.banco.db.select().from(visibilidade)).toHaveLength(1);
  });

  it("pessoa vista recebe aviso ao ligar e ao desligar", async () => {
    const c = await cenario();
    await alterar(c.familiaId, c.admin, c.a, c.b.membroId, true);
    await alterar(c.familiaId, c.admin, c.a, c.b.membroId, false);
    const avisos = (
      await amb.app.inject({ method: "GET", url: "/api/avisos", headers: auth(c.b.token) })
    ).json();
    expect(avisos).toHaveLength(2);
    const textos = avisos.map((a: { texto: string }) => a.texto).join(" | ");
    expect(textos).toContain("agora estão visíveis para Admin a");
    expect(textos).toContain("deixaram de estar visíveis para Admin a");
    const lido = await amb.app.inject({
      method: "POST",
      url: `/api/avisos/${avisos[0].id}/lido`,
      headers: auth(c.b.token),
    });
    expect(lido.statusCode).toBe(204);
  });

  it("mudança de visibilidade é auditada", async () => {
    const c = await cenario();
    await alterar(c.familiaId, c.admin, c.a, c.b.membroId, true);
    expect(
      await amb.banco.db.select().from(auditoria).where(eq(auditoria.acao, "visibilidade")),
    ).toHaveLength(1);
  });

  it("adulto não altera visibilidade (403)", async () => {
    const c = await cenario();
    expect((await alterar(c.familiaId, c.b.token, c.b.membroId, c.a, true)).statusCode).toBe(403);
  });

  it("membros de outra família são recusados (400)", async () => {
    const c = await cenario();
    const outra = await cenarioFamilia(amb, "b");
    const deFora = (
      await amb.app.inject({
        method: "GET",
        url: `/api/familias/${outra.familiaId}/membros`,
        headers: auth(outra.admin),
      })
    ).json()[0].id;
    const r = await alterar(c.familiaId, c.admin, c.a, deFora, true);
    expect(r.statusCode).toBe(400);
    expect(r.json().erro.codigo).toBe("dados_invalidos");
  });
});
