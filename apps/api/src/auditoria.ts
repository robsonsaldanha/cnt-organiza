import type { Db } from "./db/cliente.js";
import { auditoria, type AcaoAuditoria } from "./db/schema.js";
import { novoId } from "./ids.js";
import { cifrarJson, decifrarJson } from "./seguranca/cifra.js";

export type EventoAuditoria = {
  acao: AcaoAuditoria;
  entidade: string;
  entidadeId?: string;
  usuarioId?: string;
  familiaId?: string;
  antes?: unknown;
  depois?: unknown;
  ipHash?: string;
};

/**
 * Grava um evento de auditoria. `chave` é a da família (dados de família) ou a do sistema.
 * Antes/depois são cifrados: nunca passe senha, token ou código aqui.
 */
export async function registrarAuditoria(db: Db, chave: Buffer, e: EventoAuditoria): Promise<void> {
  const id = novoId();
  const local = (coluna: string) => ({ tabela: "auditoria", coluna, id });
  await db.insert(auditoria).values({
    id,
    acao: e.acao,
    entidade: e.entidade,
    entidadeId: e.entidadeId ?? null,
    usuarioId: e.usuarioId ?? null,
    familiaId: e.familiaId ?? null,
    antesCifrado: e.antes === undefined ? null : cifrarJson(chave, e.antes, local("antes_cifrado")),
    depoisCifrado:
      e.depois === undefined ? null : cifrarJson(chave, e.depois, local("depois_cifrado")),
    ipHash: e.ipHash ?? null,
  });
}

type LinhaAuditoria = typeof auditoria.$inferSelect;

export function lerAuditoria(chave: Buffer, linha: LinhaAuditoria) {
  const local = (coluna: string) => ({ tabela: "auditoria", coluna, id: linha.id });
  return {
    id: linha.id,
    quando: linha.quando,
    usuarioId: linha.usuarioId,
    familiaId: linha.familiaId,
    acao: linha.acao,
    entidade: linha.entidade,
    entidadeId: linha.entidadeId,
    antes: linha.antesCifrado
      ? decifrarJson(chave, linha.antesCifrado, local("antes_cifrado"))
      : null,
    depois: linha.depoisCifrado
      ? decifrarJson(chave, linha.depoisCifrado, local("depois_cifrado"))
      : null,
  };
}
