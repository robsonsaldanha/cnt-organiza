import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { registrarAuditoria, lerAuditoria } from "../src/auditoria.js";
import { excluirLogico, naoExcluido, reativar } from "../src/exclusao.js";
import { auditoria, membro } from "../src/db/schema.js";
import { novoId } from "../src/ids.js";
import { gerarChave } from "../src/seguranca/cifra.js";
import { bancoDeTeste } from "./apoio/banco.js";

const banco = await bancoDeTeste();
const { db } = banco;
afterAll(() => banco.fechar());
beforeEach(() => banco.limpar());

const chave = gerarChave();

async function criarMembro() {
  const id = novoId();
  await db.insert(membro).values({ id, familiaId: novoId(), usuarioId: novoId(), papel: "adulto" });
  return id;
}

describe("auditoria e exclusão lógica", () => {
  it("auditoria grava antes/depois cifrados e legíveis com a chave certa", async () => {
    await registrarAuditoria(db, chave, {
      acao: "editar",
      entidade: "membro",
      entidadeId: novoId(),
      antes: { nome: "Antigo Nome" },
      depois: { nome: "Novo Nome" },
    });
    const [linha] = await db.select().from(auditoria);
    expect(linha).toBeDefined();
    const legivel = lerAuditoria(chave, linha!);
    expect(legivel.antes).toEqual({ nome: "Antigo Nome" });
    expect(legivel.depois).toEqual({ nome: "Novo Nome" });
  });

  it("auditoria não contém o texto em claro", async () => {
    await registrarAuditoria(db, chave, {
      acao: "incluir",
      entidade: "membro",
      depois: { nome: "NomeSecretoXYZ" },
    });
    const [linha] = await db.select().from(auditoria);
    expect(linha!.depoisCifrado!.toString("latin1")).not.toContain("NomeSecretoXYZ");
  });

  it("excluirLogico preenche excluido_em/por e a linha continua no banco", async () => {
    const id = await criarMembro();
    const quem = novoId();
    await excluirLogico(db, chave, { tabela: "membro", id, usuarioId: quem });
    const [linha] = await db.select().from(membro).where(eq(membro.id, id));
    expect(linha!.excluidoEm).toBeInstanceOf(Date);
    expect(linha!.excluidoPor).toBe(quem);
  });

  it("naoExcluido esconde a linha excluída", async () => {
    const id = await criarMembro();
    await criarMembro();
    await excluirLogico(db, chave, { tabela: "membro", id, usuarioId: novoId() });
    const visiveis = await db.select().from(membro).where(naoExcluido(membro));
    expect(visiveis).toHaveLength(1);
  });

  it("reativar limpa excluido_em e audita reativar", async () => {
    const id = await criarMembro();
    await excluirLogico(db, chave, { tabela: "membro", id, usuarioId: novoId() });
    await reativar(db, chave, { tabela: "membro", id, usuarioId: novoId() });
    const [linha] = await db.select().from(membro).where(eq(membro.id, id));
    expect(linha!.excluidoEm).toBeNull();
    const reativacoes = await db.select().from(auditoria).where(eq(auditoria.acao, "reativar"));
    expect(reativacoes).toHaveLength(1);
  });
});
