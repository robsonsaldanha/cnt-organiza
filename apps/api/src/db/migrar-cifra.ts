import { sql } from "drizzle-orm";
import {
  ErroCifra,
  chaveDoSistema,
  decifrar,
  decifrarLegado,
  desembrulharChave,
  embrulharChave,
  type Local,
} from "../seguranca/cifra.js";
import { createCipheriv, randomBytes } from "node:crypto";
import type { Db } from "./cliente.js";

/**
 * Migração dos dados cifrados do formato v1 (sem AAD) para o v2 (AAD = tabela, coluna, id)
 * e das chaves de família para o embrulho com subchave. Idempotente: o que já está em v2
 * é só conferido. Roda numa transação: ou migra tudo, ou nada.
 */

/** Qual chave cifra cada coluna. `familia`: chave da família da linha; `sistema`: chave do sistema;
 * `familiaOuSistema`: da família se a linha tiver `familia_id`, senão a do sistema. */
type Regra = "familia" | "sistema" | "familiaOuSistema";

export const COLUNAS_CIFRADAS: { tabela: string; colunas: string[]; regra: Regra }[] = [
  { tabela: "usuario", colunas: ["email_cifrado", "nome_cifrado"], regra: "sistema" },
  { tabela: "familia", colunas: ["nome_cifrado"], regra: "familia" },
  { tabela: "aviso", colunas: ["texto_cifrado"], regra: "familiaOuSistema" },
  { tabela: "auditoria", colunas: ["antes_cifrado", "depois_cifrado"], regra: "familiaOuSistema" },
  { tabela: "categoria", colunas: ["nome_cifrado"], regra: "familia" },
  {
    tabela: "conta",
    colunas: ["nome_cifrado", "saldo_inicial_cifrado", "limite_cifrado"],
    regra: "familia",
  },
  { tabela: "cartao_repasse", colunas: ["limite_cifrado"], regra: "familia" },
  {
    tabela: "lancamento",
    colunas: ["valor_cifrado", "descricao_cifrado", "favorecido_cifrado"],
    regra: "familia",
  },
  {
    tabela: "conta_pagar",
    colunas: ["descricao_cifrado", "favorecido_cifrado", "valor_cifrado"],
    regra: "familia",
  },
  { tabela: "sugestao", colunas: ["valor_cifrado", "estabelecimento_cifrado"], regra: "familia" },
  {
    tabela: "compromisso",
    colunas: ["descricao_cifrado", "favorecido_cifrado", "valor_cifrado"],
    regra: "familia",
  },
  { tabela: "compromisso_valor", colunas: ["valor_cifrado"], regra: "familia" },
  { tabela: "fitness_registro", colunas: ["dados_cifrado"], regra: "familia" },
  { tabela: "tarefa_lista", colunas: ["nome_cifrado"], regra: "familia" },
  { tabela: "tarefa_coluna", colunas: ["nome_cifrado"], regra: "familia" },
  { tabela: "tarefa_etiqueta", colunas: ["nome_cifrado"], regra: "familia" },
  { tabela: "tarefa", colunas: ["titulo_cifrado", "notas_cifrado"], regra: "familia" },
  { tabela: "tarefa_item", colunas: ["texto_cifrado"], regra: "familia" },
];

export type ResultadoMigracao = { familias: number; migrados: number; jaNoFormatoNovo: number };

type Linha = Record<string, unknown> & { id: string; familia_id?: string | null };

async function linhas(db: Db, consulta: string): Promise<Linha[]> {
  const [r] = (await db.execute(sql.raw(consulta))) as unknown as [Linha[]];
  return r;
}

/** Cifra no formato v2 a partir de bytes já decifrados (a API de `cifrar` recebe texto). */
function cifrarV2(chave: Buffer, dado: Buffer, local: Local): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  c.setAAD(Buffer.from(`cnt-organiza|${local.tabela}|${local.coluna}|${local.id}`, "utf8"));
  const corpo = Buffer.concat([c.update(dado), c.final()]);
  return Buffer.concat([Buffer.from([2]), iv, c.getAuthTag(), corpo]);
}

export async function migrarCifra(
  dbRaiz: Db,
  mestra: Buffer,
  opcoes: { aplicar: boolean },
): Promise<ResultadoMigracao> {
  const sistema = chaveDoSistema(mestra);
  const r: ResultadoMigracao = { familias: 0, migrados: 0, jaNoFormatoNovo: 0 };

  const trabalho = async (db: Db) => {
    // 1. Chaves das famílias: abre no formato antigo (mestra pura) ou novo; regrava no novo.
    const chaves = new Map<string, Buffer>();
    for (const f of await linhas(db, "SELECT id, chave_cifrada FROM familia")) {
      const embrulhada = f.chave_cifrada as Buffer;
      let chave: Buffer;
      try {
        chave = desembrulharChave(mestra, embrulhada, f.id);
        r.jaNoFormatoNovo++;
      } catch (e) {
        if (!(e instanceof ErroCifra)) throw e;
        chave = decifrarLegado(mestra, embrulhada);
        if (opcoes.aplicar)
          await db.execute(
            sql`UPDATE familia SET chave_cifrada = ${embrulharChave(mestra, chave, f.id)} WHERE id = ${f.id}`,
          );
        r.migrados++;
      }
      chaves.set(f.id, chave);
      r.familias++;
    }

    // 2. Cada coluna cifrada de cada linha.
    for (const t of COLUNAS_CIFRADAS) {
      const temFamilia = t.tabela !== "usuario";
      const colFamilia = t.tabela === "familia" ? "id AS familia_id" : "familia_id";
      const cols = ["id", ...(temFamilia ? [colFamilia] : []), ...t.colunas].join(", ");
      for (const l of await linhas(db, `SELECT ${cols} FROM \`${t.tabela}\``)) {
        const daFamilia = l.familia_id ? chaves.get(l.familia_id) : undefined;
        if (l.familia_id && !daFamilia) throw new Error(`Família sem chave: ${t.tabela} ${l.id}`);
        const nova =
          t.regra === "sistema"
            ? sistema
            : t.regra === "familia"
              ? daFamilia!
              : (daFamilia ?? sistema);
        // Dados antigos podem ter usado a chave do sistema mesmo com família (avisos).
        const candidatas = [nova, ...(nova === sistema ? [] : [sistema])];
        for (const coluna of t.colunas) {
          const dado = l[coluna] as Buffer | null;
          if (!dado) continue;
          const local: Local = { tabela: t.tabela, coluna, id: l.id };
          if (dado[0] === 2) {
            decifrar(nova, dado, local); // confere: lança se a linha não estiver certa
            r.jaNoFormatoNovo++;
            continue;
          }
          let claro: Buffer | null = null;
          for (const k of candidatas) {
            try {
              claro = decifrarLegado(k, dado);
              break;
            } catch (e) {
              if (!(e instanceof ErroCifra)) throw e;
            }
          }
          if (!claro) throw new Error(`Não decifrou: ${t.tabela}.${coluna} ${l.id}`);
          if (opcoes.aplicar)
            await db.execute(
              sql`UPDATE ${sql.raw(`\`${t.tabela}\``)} SET ${sql.raw(`\`${coluna}\``)} = ${cifrarV2(nova, claro, local)} WHERE id = ${l.id}`,
            );
          r.migrados++;
        }
      }
    }
  };

  if (opcoes.aplicar) await dbRaiz.transaction(async (tx) => trabalho(tx as unknown as Db));
  else await trabalho(dbRaiz);
  return r;
}
