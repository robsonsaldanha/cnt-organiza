import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ativacaoDev, auditoria, usuario } from "../src/db/schema.js";
import { gerarAtivacao } from "../src/modulos/dev/ativacao.js";
import { hashEmail } from "../src/seguranca/cifra.js";
import { ambienteDeTeste } from "./apoio/app.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

const ativar = (codigo: string, senha = "senha-do-dev-123") =>
  amb.app.inject({ method: "POST", url: "/api/dev/ativar", payload: { codigo, senha } });

describe("ativação da conta dev", () => {
  it("ativa dev com código válido e senha forte, e o dev consegue logar", async () => {
    const codigo = await gerarAtivacao(amb.ctx);
    const r = await ativar(codigo);
    expect(r.statusCode).toBe(201);
    const [u] = await amb.banco.db
      .select()
      .from(usuario)
      .where(eq(usuario.emailHash, hashEmail(amb.ctx.config.chaveHmac, amb.ctx.config.devEmail)));
    expect(u!.eDev).toBe(true);
    expect(u!.senhaTemporaria).toBe(false);
    expect((await amb.login(amb.ctx.config.devEmail, "senha-do-dev-123")).statusCode).toBe(200);
  });

  it("código só vale uma vez", async () => {
    const codigo = await gerarAtivacao(amb.ctx);
    expect((await ativar(codigo)).statusCode).toBe(201);
    const r = await ativar(codigo);
    expect(r.statusCode).toBe(400);
    expect(r.json().erro.codigo).toBe("codigo_invalido");
  });

  it("código expirado é recusado", async () => {
    const codigo = await gerarAtivacao(amb.ctx);
    amb.fixarRelogio(new Date(Date.now() + 25 * 3600_000));
    const r = await ativar(codigo);
    expect(r.json().erro.codigo).toBe("codigo_invalido");
  });

  it("código aceita sem hífen e com espaços", async () => {
    const codigo = await gerarAtivacao(amb.ctx);
    expect((await ativar(` ${codigo.replace(/-/g, "")} `)).statusCode).toBe(201);
  });

  it("senha curta é recusada e não consome o código", async () => {
    const codigo = await gerarAtivacao(amb.ctx);
    expect((await ativar(codigo, "curta")).statusCode).toBe(400);
    const [a] = await amb.banco.db.select().from(ativacaoDev);
    expect(a!.usadoEm).toBeNull();
    expect((await ativar(codigo)).statusCode).toBe(201);
  });

  it("ativação é auditada sem o código no registro", async () => {
    const codigo = await gerarAtivacao(amb.ctx);
    await ativar(codigo);
    const linhas = await amb.banco.db
      .select()
      .from(auditoria)
      .where(eq(auditoria.acao, "ativar_dev"));
    expect(linhas).toHaveLength(1);
    const bruto = JSON.stringify(linhas[0]);
    expect(bruto).not.toContain(codigo);
  });

  it("11ª tentativa no mesmo minuto responde 429", async () => {
    for (let i = 0; i < 10; i++) await ativar("AAAA-BBBB-CCCC");
    expect((await ativar("AAAA-BBBB-CCCC")).statusCode).toBe(429);
  });
});
