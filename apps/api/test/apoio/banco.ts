import { sql } from "drizzle-orm";
import { criarDb, type Db } from "../../src/db/cliente.js";

const TABELAS = [
  "fitness_registro",
  "mercado_lista_item",
  "mercado_lista",
  "mercado_produto",
  "mercado_categoria",
  "tarefa_item",
  "tarefa",
  "tarefa_etiqueta",
  "tarefa_coluna",
  "tarefa_lista",
  "compromisso_valor",
  "compromisso",
  "sugestao",
  "conta_pagar",
  "lancamento",
  "cartao_repasse",
  "conta",
  "categoria",
  "auditoria",
  "ativacao_dev",
  "sessao",
  "aviso",
  "visibilidade",
  "membro",
  "familia",
  "usuario",
];

export function urlDeTeste(): string {
  const url = process.env.DATABASE_URL_TESTE;
  if (!url) {
    throw new Error(
      "DATABASE_URL_TESTE ausente: rode scripts/tunel-banco.sh e crie apps/api/.env.teste (ver docs/BANCO.md).",
    );
  }
  const nome = new URL(url).pathname.slice(1);
  if (!nome.endsWith("_teste"))
    throw new Error(`Recusado: "${nome}" não é um banco de teste (_teste).`);
  return url;
}

/** Conexão com o banco de teste. `limpar` esvazia todas as tabelas (só permitido em bancos *_teste). */
export async function bancoDeTeste(): Promise<{
  db: Db;
  limpar(): Promise<void>;
  fechar(): Promise<void>;
}> {
  const { db, fechar } = criarDb(urlDeTeste());
  return {
    db,
    fechar,
    async limpar() {
      for (const t of TABELAS) await db.execute(sql.raw(`TRUNCATE TABLE \`${t}\``));
    },
  };
}
