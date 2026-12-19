import { eq, isNull, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";
import { registrarAuditoria } from "./auditoria.js";
import type { Db } from "./db/cliente.js";
import {
  compromisso,
  aviso,
  cartaoRepasse,
  categoria,
  conta,
  contaPagar,
  familia,
  fitnessRegistro,
  lancamento,
  membro,
  mercadoCategoria,
  mercadoLista,
  mercadoListaItem,
  mercadoProduto,
  sugestao,
  tarefa,
  tarefaColuna,
  tarefaEtiqueta,
  tarefaItem,
  tarefaLista,
  usuario,
  visibilidade,
} from "./db/schema.js";
import { erros } from "./erros.js";

/** Tabelas de domínio que aceitam exclusão lógica e reativação. */
export const TABELAS_DOMINIO = {
  usuario,
  familia,
  membro,
  visibilidade,
  aviso,
  categoria,
  conta,
  cartao_repasse: cartaoRepasse,
  lancamento,
  conta_pagar: contaPagar,
  sugestao,
  compromisso,
  fitness_registro: fitnessRegistro,
  tarefa_lista: tarefaLista,
  tarefa_coluna: tarefaColuna,
  tarefa_etiqueta: tarefaEtiqueta,
  tarefa,
  tarefa_item: tarefaItem,
  mercado_categoria: mercadoCategoria,
  mercado_produto: mercadoProduto,
  mercado_lista: mercadoLista,
  mercado_lista_item: mercadoListaItem,
} as const;
export type NomeTabelaDominio = keyof typeof TABELAS_DOMINIO;

type ComExclusao = { excluidoEm: MySqlColumn };

/** Condição padrão de leitura: esconde o que foi excluído. */
export function naoExcluido(tabela: ComExclusao): SQL {
  return isNull(tabela.excluidoEm);
}

type Alvo = { tabela: NomeTabelaDominio; id: string; usuarioId: string; familiaId?: string };

/** Só marca/desmarca a exclusão, sem auditar: para quem grava a própria linha de auditoria. */
export async function marcarExclusao(db: Db, alvo: Alvo, excluir: boolean): Promise<void> {
  // As tabelas de domínio compartilham as colunas de rastreio; o cast mantém a chamada tipada.
  const t = TABELAS_DOMINIO[alvo.tabela] as unknown as typeof membro;
  const [r] = await db
    .update(t)
    .set({
      excluidoEm: excluir ? new Date() : null,
      excluidoPor: excluir ? alvo.usuarioId : null,
      atualizadoEm: new Date(),
      atualizadoPor: alvo.usuarioId,
    })
    .where(eq(t.id, alvo.id));
  if (r.affectedRows === 0) throw erros.naoEncontrado();
}

export async function excluirLogico(db: Db, chave: Buffer, alvo: Alvo): Promise<void> {
  await marcarExclusao(db, alvo, true);
  await registrarAuditoria(db, chave, {
    acao: "excluir",
    entidade: alvo.tabela,
    entidadeId: alvo.id,
    usuarioId: alvo.usuarioId,
    familiaId: alvo.familiaId,
  });
}

export async function reativar(db: Db, chave: Buffer, alvo: Alvo): Promise<void> {
  await marcarExclusao(db, alvo, false);
  await registrarAuditoria(db, chave, {
    acao: "reativar",
    entidade: alvo.tabela,
    entidadeId: alvo.id,
    usuarioId: alvo.usuarioId,
    familiaId: alvo.familiaId,
  });
}
