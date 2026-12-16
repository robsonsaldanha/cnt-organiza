import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditoria, aviso, membro } from "../src/db/schema.js";
import { novoId } from "../src/ids.js";
import { cifrar } from "../src/seguranca/cifra.js";
import { ambienteDeTeste, auth, SENHA_BOA } from "./apoio/app.js";
import { cadastrarAdulto, cenarioFamilia } from "./apoio/familia.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

const EMAIL = "pessoa@exemplo.test";
const trocar = (token: string, senhaAtual: string) =>
  amb.app.inject({
    method: "POST",
    url: "/api/auth/trocar-senha",
    headers: auth(token),
    payload: { senhaAtual, senhaNova: "outra-senha-boa-123" },
  });
const acoes = async (acao: "trocar_senha_falhou" | "sessoes_revogadas" | "reativar") =>
  amb.banco.db.select().from(auditoria).where(eq(auditoria.acao, acao));

describe("melhorias de segurança da Fase 2", () => {
  it("errar a senha atual na troca conta para o bloqueio e derruba as sessões", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const login = (await amb.login(EMAIL)).json();
    for (let i = 0; i < 4; i++)
      expect((await trocar(login.acesso, "errada-errada")).statusCode).toBe(401);
    expect((await trocar(login.acesso, "errada-errada")).statusCode).toBe(423);
    // Bloqueado: nem a senha certa troca, o refresh antigo não renova e o login recusa.
    expect((await trocar(login.acesso, SENHA_BOA)).statusCode).not.toBe(200);
    const r = await amb.app.inject({
      method: "POST",
      url: "/api/auth/renovar",
      payload: { refresh: login.refresh },
    });
    expect(r.statusCode).toBe(401);
    expect((await amb.login(EMAIL)).statusCode).toBe(423);
    expect((await acoes("trocar_senha_falhou")).length).toBeGreaterThanOrEqual(5);
    expect((await acoes("sessoes_revogadas")).length).toBe(1);
  });

  it("reuso de refresh (roubo) fica na auditoria", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const { refresh } = (await amb.login(EMAIL)).json();
    const renovar = () =>
      amb.app.inject({ method: "POST", url: "/api/auth/renovar", payload: { refresh } });
    expect((await renovar()).statusCode).toBe(200);
    expect((await renovar()).statusCode).toBe(401);
    const [linha] = await acoes("sessoes_revogadas");
    expect(linha).toBeDefined();
  });

  it("religar a visibilidade grava uma só linha de auditoria", async () => {
    const { familiaId, admin } = await cenarioFamilia(amb);
    const b = await cadastrarAdulto(amb, familiaId, admin, "b@exemplo.test", "B");
    const c = await cadastrarAdulto(amb, familiaId, admin, "c@exemplo.test", "C");
    const mudar = (permitido: boolean) =>
      amb.app.inject({
        method: "PUT",
        url: `/api/familias/${familiaId}/visibilidade`,
        headers: auth(admin),
        payload: { quemVe: b.membroId, quemEVisto: c.membroId, permitido },
      });
    for (const p of [true, false, true]) expect((await mudar(p)).statusCode).toBe(200);
    const linhas = await amb.banco.db
      .select()
      .from(auditoria)
      .where(eq(auditoria.entidade, "visibilidade"));
    expect(linhas.map((l) => l.acao)).toEqual(["visibilidade", "visibilidade", "visibilidade"]);
    expect(new Set(linhas.map((l) => l.entidadeId)).size).toBe(1);
  });

  it("aviso excluído não pode ser marcado como lido", async () => {
    await amb.usuarioPronto({ email: EMAIL });
    const token = await amb.tokenDe(EMAIL);
    const [eu] = (await amb.app.inject({ method: "GET", url: "/api/eu", headers: auth(token) }))
      .json()
      .id.split(" ");
    const id = novoId();
    await amb.banco.db.insert(aviso).values({
      id,
      usuarioId: eu,
      tipo: "teste",
      textoCifrado: cifrar(amb.ctx.chaves.sistema, "oi", {
        tabela: "aviso",
        coluna: "texto_cifrado",
        id,
      }),
      excluidoEm: new Date(),
    });
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/avisos/${id}/lido`,
      headers: auth(token),
    });
    expect(r.statusCode).toBe(404);
  });

  it("sair tem limite de tentativas", async () => {
    let ultimo = 0;
    for (let i = 0; i < 11; i++) {
      const r = await amb.app.inject({
        method: "POST",
        url: "/api/auth/sair",
        remoteAddress: "203.0.113.9",
        payload: { refresh: "nao-existe" },
      });
      ultimo = r.statusCode;
    }
    expect(ultimo).toBe(429);
  });

  it("admin não reseta a senha de quem também é de outra família", async () => {
    const a = await cenarioFamilia(amb, "a");
    const b = await cenarioFamilia(amb, "b");
    const pessoa = await cadastrarAdulto(amb, a.familiaId, a.admin, "dupla@exemplo.test");
    // A mesma pessoa também passa a ser membro da família B.
    await amb.banco.db.insert(membro).values({
      id: novoId(),
      familiaId: b.familiaId,
      usuarioId: pessoa.usuarioId,
      papel: "adulto",
    });
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/familias/${a.familiaId}/membros/${pessoa.membroId}/resetar-senha`,
      headers: auth(a.admin),
    });
    expect(r.statusCode).toBe(409);
    const [m] = await amb.banco.db
      .select()
      .from(membro)
      .where(and(eq(membro.familiaId, a.familiaId), eq(membro.usuarioId, pessoa.usuarioId)));
    expect(m).toBeDefined();
  });

  it("admin pode resetar a senha e remover outro admin da mesma família (decisão do Robson)", async () => {
    const { familiaId, admin } = await cenarioFamilia(amb);
    const r = await amb.app.inject({
      method: "POST",
      url: `/api/familias/${familiaId}/membros`,
      headers: auth(admin),
      payload: { nome: "Outro Admin", email: "outro-admin@exemplo.test", papel: "admin_familia" },
    });
    const { membroId } = r.json();
    const reset = await amb.app.inject({
      method: "POST",
      url: `/api/familias/${familiaId}/membros/${membroId}/resetar-senha`,
      headers: auth(admin),
    });
    expect(reset.statusCode).toBe(200);
    const remover = await amb.app.inject({
      method: "DELETE",
      url: `/api/familias/${familiaId}/membros/${membroId}`,
      headers: auth(admin),
    });
    expect(remover.statusCode).toBe(204);
  });
});
