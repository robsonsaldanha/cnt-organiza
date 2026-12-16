import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { registrarAuditoria } from "../../auditoria.js";
import { emTransacao, type Contexto } from "../../contexto.js";
import { auditoria, categoria, contaPagar, lancamento, membro, usuario } from "../../db/schema.js";
import { naoExcluido } from "../../exclusao.js";
import { novoId } from "../../ids.js";
import { cifrar, decifrar } from "../../seguranca/cifra.js";
import { nomeDe } from "../usuarios.js";
import { CATEGORIAS_PADRAO, semearCategorias } from "./categorias.js";
import { em, cifrarCentavos, cifrarOpcional, dataSchema } from "./comum.js";
import { METODOS } from "./listas.js";

/** Linha normalizada pelo conversor (scripts/importacao/planilha-para-json.py). */
export const linhaImportacao = z.object({
  vencimento: dataSchema,
  descricao: z.string().trim().min(1).max(200),
  categoria: z.string().trim().min(1).max(60).nullable(),
  favorecido: z.string().trim().max(200).nullable(),
  valorCentavos: z.number().int().positive().nullable(),
  pagoPor: z.string().trim().min(1),
  metodo: z.enum(METODOS).nullable(),
  paga: z.boolean(),
  parcelaNumero: z.number().int().positive().optional(),
  parcelaTotal: z.number().int().positive().optional(),
});
export type LinhaImportacao = z.infer<typeof linhaImportacao>;

export type Previa = {
  linhas: number;
  pagas: number;
  abertas: number;
  semValor: number;
  pagasSemValor: number;
  totalPagoCentavos: number;
  totalAbertoCentavos: number;
  categoriasNovas: string[];
  pessoas: Record<string, string>;
  porCategoria: Record<string, number>;
  periodo: { de: string; ate: string };
};

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * Importa o histórico da planilha como contas a pagar (pagas e em aberto); cada paga com valor
 * ganha também o lançamento (origem "importacao"). Sem `gravar`, só calcula a prévia.
 * Recusa se a família já tiver importação (rodar duas vezes duplicaria tudo).
 */
export async function importarPlanilha(
  ctx: Contexto,
  opcoes: { familiaId: string; linhas: unknown[]; gravar: boolean; autorId: string },
): Promise<Previa> {
  const linhas = opcoes.linhas.map((l, i) => {
    const r = linhaImportacao.safeParse(l);
    if (!r.success) throw new Error(`linha ${i + 1} inválida: ${r.error.issues[0]?.message}`);
    return r.data;
  });
  if (linhas.length === 0) throw new Error("nenhuma linha");
  const fid = opcoes.familiaId;
  const chave = await ctx.chaves.daFamilia(fid);

  const membros = await ctx.db
    .select({
      id: membro.id,
      usuarioId: membro.usuarioId,
      papel: membro.papel,
      nomeCifrado: usuario.nomeCifrado,
    })
    .from(membro)
    .innerJoin(usuario, eq(usuario.id, membro.usuarioId))
    .where(and(eq(membro.familiaId, fid), naoExcluido(membro)))
    .orderBy(asc(membro.criadoEm));
  // Quem roda a importação é a conta de suporte (dev): é ela que fica como autora na auditoria.
  const [operador] = await ctx.db.select().from(usuario).where(eq(usuario.id, opcoes.autorId));
  if (!operador?.eDev) throw new Error("a importação é feita pela conta de suporte (dev)");
  const autor = operador.id;

  // "Robson" na planilha → membro cujo primeiro nome é Robson.
  const pessoas: Record<string, string> = {};
  for (const nome of new Set(linhas.map((l) => l.pagoPor))) {
    const m = membros.find(
      (x) =>
        semAcento(
          nomeDe(ctx, { id: x.usuarioId, nomeCifrado: x.nomeCifrado }).split(" ")[0] ?? "",
        ) === semAcento(nome),
    );
    if (!m) throw new Error(`"${nome}" não é membro da família: cadastre antes de importar`);
    pessoas[nome] = m.id;
  }

  // Marcador: o registro de auditoria do lote (vale mesmo se nenhuma linha virou lançamento).
  const ja = await ctx.db
    .select({ id: auditoria.id })
    .from(auditoria)
    .where(and(eq(auditoria.familiaId, fid), eq(auditoria.entidade, "importacao")))
    .limit(1);
  if (ja.length) throw new Error("esta família já tem dados importados");

  let categorias = await lerCategoriasCom(ctx);
  const nomesCategoria = [
    ...new Set(linhas.map((l) => l.categoria).filter((c): c is string => !!c)),
  ];
  // Família sem categorias recebe a lista padrão antes da importação.
  const conhecidas = categorias.size
    ? new Set(categorias.keys())
    : new Set(CATEGORIAS_PADRAO.filter((c) => c.tipo === "despesa").map((c) => semAcento(c.nome)));
  const categoriasNovas = nomesCategoria.filter((n) => !conhecidas.has(semAcento(n)));

  const porCategoria: Record<string, number> = {};
  for (const l of linhas)
    porCategoria[l.categoria ?? "Sem categoria"] =
      (porCategoria[l.categoria ?? "Sem categoria"] ?? 0) + 1;
  const datas = linhas.map((l) => l.vencimento).sort();
  const previa: Previa = {
    linhas: linhas.length,
    pagas: linhas.filter((l) => l.paga).length,
    abertas: linhas.filter((l) => !l.paga).length,
    semValor: linhas.filter((l) => l.valorCentavos === null).length,
    pagasSemValor: linhas.filter((l) => l.paga && l.valorCentavos === null).length,
    totalPagoCentavos: linhas.filter((l) => l.paga).reduce((s, l) => s + (l.valorCentavos ?? 0), 0),
    totalAbertoCentavos: linhas
      .filter((l) => !l.paga)
      .reduce((s, l) => s + (l.valorCentavos ?? 0), 0),
    categoriasNovas,
    pessoas,
    porCategoria,
    periodo: { de: datas[0]!, ate: datas[datas.length - 1]! },
  };
  if (!opcoes.gravar) return previa;

  await emTransacao(ctx, async (ctx) => {
    if (categorias.size === 0) {
      await semearCategorias(ctx, chave, fid, autor);
      categorias = await lerCategoriasCom(ctx);
    }
    for (const nome of nomesCategoria.filter((n) => !categorias.has(semAcento(n)))) {
      const id = novoId();
      await ctx.db.insert(categoria).values({
        id,
        familiaId: fid,
        nomeCifrado: cifrar(chave, nome, em("categoria", id)("nome_cifrado")),
        tipo: "despesa",
        icone: "tag",
        cor: "#8E8E93",
        ordem: 50,
        criadoPor: autor,
        atualizadoPor: autor,
      });
      categorias.set(semAcento(nome), id);
    }

    // Parcelas da mesma dívida compartilham o grupo.
    const grupos = new Map<string, string>();
    let importadas = 0;
    for (const l of linhas) {
      const chaveGrupo = l.parcelaTotal ? `${l.descricao}|${l.favorecido ?? ""}` : null;
      if (chaveGrupo && !grupos.has(chaveGrupo)) grupos.set(chaveGrupo, novoId());
      const membroId = pessoas[l.pagoPor]!;
      const categoriaId = l.categoria ? (categorias.get(semAcento(l.categoria)) ?? null) : null;
      const contaPagarId = novoId();
      const lancamentoId = l.paga && l.valorCentavos ? novoId() : null;
      if (lancamentoId) {
        await ctx.db.insert(lancamento).values({
          id: lancamentoId,
          familiaId: fid,
          membroId,
          tipo: "despesa",
          valorCifrado: cifrarCentavos(
            chave,
            l.valorCentavos!,
            em("lancamento", lancamentoId)("valor_cifrado"),
          ),
          data: l.vencimento,
          descricaoCifrado: cifrar(
            chave,
            l.descricao,
            em("lancamento", lancamentoId)("descricao_cifrado"),
          ),
          favorecidoCifrado: cifrarOpcional(
            chave,
            l.favorecido,
            em("lancamento", lancamentoId)("favorecido_cifrado"),
          ),
          categoriaId,
          contaId: null,
          contaDestinoId: null,
          escopo: "familia",
          metodo: l.metodo,
          pagoPorMembroId: membroId,
          origem: "importacao",
          parcelaNumero: l.parcelaNumero ?? null,
          parcelaTotal: l.parcelaTotal ?? null,
          grupoId: chaveGrupo ? grupos.get(chaveGrupo)! : null,
          contaPagarId,
          criadoPor: autor,
          atualizadoPor: autor,
        });
      }
      await ctx.db.insert(contaPagar).values({
        id: contaPagarId,
        familiaId: fid,
        membroId,
        descricaoCifrado: cifrar(
          chave,
          l.descricao,
          em("conta_pagar", contaPagarId)("descricao_cifrado"),
        ),
        favorecidoCifrado: cifrarOpcional(
          chave,
          l.favorecido,
          em("conta_pagar", contaPagarId)("favorecido_cifrado"),
        ),
        categoriaId,
        valorCifrado: l.valorCentavos
          ? cifrarCentavos(chave, l.valorCentavos, em("conta_pagar", contaPagarId)("valor_cifrado"))
          : null,
        vencimento: l.vencimento,
        status: l.paga ? "paga" : "pendente",
        recorrencia: "nenhuma",
        grupoId: chaveGrupo ? grupos.get(chaveGrupo)! : null,
        parcelaNumero: l.parcelaNumero ?? null,
        parcelaTotal: l.parcelaTotal ?? null,
        contaId: null,
        metodo: l.metodo,
        pagoPorMembroId: l.paga ? membroId : null,
        escopo: "familia",
        lancamentoId,
        criadoPor: autor,
        atualizadoPor: autor,
      });
      importadas++;
    }
    // Um registro de auditoria para o lote (os itens ficam identificáveis por origem = importacao).
    await registrarAuditoria(ctx.db, chave, {
      acao: "incluir",
      entidade: "importacao",
      familiaId: fid,
      usuarioId: autor,
      depois: { ...previa, importadas },
    });
  });
  return previa;

  async function lerCategoriasCom(c: Contexto) {
    const linhasCat = await c.db
      .select()
      .from(categoria)
      .where(
        and(eq(categoria.familiaId, fid), eq(categoria.tipo, "despesa"), naoExcluido(categoria)),
      );
    return new Map(
      linhasCat.map((x) => [
        semAcento(decifrar(chave, x.nomeCifrado, em("categoria", x.id)("nome_cifrado"))),
        x.id,
      ]),
    );
  }
}
