import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  customType,
  date,
  double,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import {
  AO_TERMINAR,
  BANCOS,
  ESCOPOS,
  PERIODICIDADES,
  STATUS_COMPROMISSO,
  TIPOS_COMPROMISSO,
  METODOS,
  ORIGENS,
  RECORRENCIAS,
  STATUS_CONTA_PAGAR,
  STATUS_SUGESTAO,
  TIPOS_CATEGORIA,
  TIPOS_CONTA,
  TIPOS_LANCAMENTO,
} from "../modulos/financas/listas.js";
import {
  PRIORIDADES,
  STATUS_TAREFA,
  TIPOS_TAREFA,
  UNIDADES_MERCADO,
  VISOES_LISTA,
} from "../modulos/tarefas/listas.js";
import type { Repeticao } from "../modulos/tarefas/regras.js";

/** Coluna binária para dados cifrados (Buffer). */
const cifrado = customType<{ data: Buffer; driverData: Buffer; config: { tamanho?: "medio" } }>({
  dataType(config) {
    return config?.tamanho === "medio" ? "mediumblob" : "varbinary(2048)";
  },
});

const id = () => char("id", { length: 36 }).primaryKey();
const quando = (nome: string) => datetime(nome, { mode: "date", fsp: 3 });
const agora = sql`CURRENT_TIMESTAMP(3)`;

/** Colunas comuns a toda tabela de domínio: rastreio e exclusão lógica. */
const rastreio = {
  criadoEm: quando("criado_em").notNull().default(agora),
  criadoPor: char("criado_por", { length: 36 }),
  atualizadoEm: quando("atualizado_em").notNull().default(agora),
  atualizadoPor: char("atualizado_por", { length: 36 }),
  excluidoEm: quando("excluido_em"),
  excluidoPor: char("excluido_por", { length: 36 }),
};

export const usuario = mysqlTable(
  "usuario",
  {
    id: id(),
    emailHash: char("email_hash", { length: 64 }).notNull(),
    emailCifrado: cifrado("email_cifrado").notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    senhaHash: varchar("senha_hash", { length: 255 }),
    senhaTemporaria: boolean("senha_temporaria").notNull().default(false),
    senhaExpiraEm: quando("senha_expira_em"),
    eDev: boolean("e_dev").notNull().default(false),
    falhasLogin: int("falhas_login").notNull().default(0),
    bloqueadoAte: quando("bloqueado_ate"),
    ...rastreio,
  },
  (t) => [uniqueIndex("usuario_email_hash").on(t.emailHash)],
);

export const familia = mysqlTable("familia", {
  id: id(),
  nomeCifrado: cifrado("nome_cifrado").notNull(),
  chaveCifrada: cifrado("chave_cifrada").notNull(),
  ...rastreio,
});

export const PAPEIS = ["admin_familia", "adulto", "dependente"] as const;
export type Papel = (typeof PAPEIS)[number];

export const membro = mysqlTable(
  "membro",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    usuarioId: char("usuario_id", { length: 36 }).notNull(),
    papel: mysqlEnum("papel", PAPEIS).notNull(),
    responsavelId: char("responsavel_id", { length: 36 }),
    ...rastreio,
  },
  (t) => [uniqueIndex("membro_familia_usuario").on(t.familiaId, t.usuarioId)],
);

export const visibilidade = mysqlTable(
  "visibilidade",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    quemVeId: char("quem_ve_id", { length: 36 }).notNull(),
    quemEVistoId: char("quem_e_visto_id", { length: 36 }).notNull(),
    ...rastreio,
  },
  (t) => [uniqueIndex("visibilidade_par").on(t.familiaId, t.quemVeId, t.quemEVistoId)],
);

export const aviso = mysqlTable(
  "aviso",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }),
    usuarioId: char("usuario_id", { length: 36 }).notNull(),
    tipo: varchar("tipo", { length: 40 }).notNull(),
    textoCifrado: cifrado("texto_cifrado").notNull(),
    lidoEm: quando("lido_em"),
    ...rastreio,
  },
  (t) => [index("aviso_usuario").on(t.usuarioId)],
);

export const sessao = mysqlTable(
  "sessao",
  {
    id: id(),
    usuarioId: char("usuario_id", { length: 36 }).notNull(),
    refreshHash: char("refresh_hash", { length: 64 }).notNull(),
    expiraEm: quando("expira_em").notNull(),
    usadoEm: quando("usado_em"),
    revogadoEm: quando("revogado_em"),
    criadoEm: quando("criado_em").notNull().default(agora),
  },
  (t) => [uniqueIndex("sessao_refresh").on(t.refreshHash), index("sessao_usuario").on(t.usuarioId)],
);

export const ativacaoDev = mysqlTable(
  "ativacao_dev",
  {
    id: id(),
    codigoHash: char("codigo_hash", { length: 64 }).notNull(),
    expiraEm: quando("expira_em").notNull(),
    usadoEm: quando("usado_em"),
    criadoEm: quando("criado_em").notNull().default(agora),
  },
  (t) => [uniqueIndex("ativacao_codigo").on(t.codigoHash)],
);

export const ACOES = [
  "incluir",
  "editar",
  "excluir",
  "reativar",
  "login",
  "login_falhou",
  "trocar_senha",
  "resetar_senha",
  "visibilidade",
  "acesso_dev",
  "ativar_dev",
  "trocar_senha_falhou",
  "sessoes_revogadas",
] as const;
export type AcaoAuditoria = (typeof ACOES)[number];

export const auditoria = mysqlTable(
  "auditoria",
  {
    id: id(),
    quando: quando("quando").notNull().default(agora),
    usuarioId: char("usuario_id", { length: 36 }),
    familiaId: char("familia_id", { length: 36 }),
    acao: mysqlEnum("acao", ACOES).notNull(),
    entidade: varchar("entidade", { length: 40 }).notNull(),
    entidadeId: char("entidade_id", { length: 36 }),
    antesCifrado: cifrado("antes_cifrado", { tamanho: "medio" }),
    depoisCifrado: cifrado("depois_cifrado", { tamanho: "medio" }),
    ipHash: char("ip_hash", { length: 64 }),
  },
  (t) => [
    index("auditoria_familia_quando").on(t.familiaId, t.quando),
    index("auditoria_usuario_quando").on(t.usuarioId, t.quando),
  ],
);

// ---------------------------------------------------------------- Finanças (Fase 4)

export const categoria = mysqlTable(
  "categoria",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    tipo: mysqlEnum("tipo", TIPOS_CATEGORIA).notNull(),
    icone: varchar("icone", { length: 40 }).notNull(),
    cor: varchar("cor", { length: 9 }).notNull(),
    ordem: int("ordem").notNull().default(0),
    ...rastreio,
  },
  (t) => [index("categoria_familia").on(t.familiaId)],
);

export const conta = mysqlTable(
  "conta",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    donoMembroId: char("dono_membro_id", { length: 36 }).notNull(),
    conjunta: boolean("conjunta").notNull().default(false),
    tipo: mysqlEnum("tipo", TIPOS_CONTA).notNull(),
    banco: mysqlEnum("banco", BANCOS).notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    saldoInicialCifrado: cifrado("saldo_inicial_cifrado").notNull(),
    limiteCifrado: cifrado("limite_cifrado"),
    diaFechamento: int("dia_fechamento"),
    diaVencimento: int("dia_vencimento"),
    /** Cartão de crédito que faz parte de uma conta corrente (mesmo banco, mesma conta). */
    contaVinculadaId: char("conta_vinculada_id", { length: 36 }),
    /** Cartão: fatura que já estava em aberto ao cadastrar (não é gasto do app) e quando vence. */
    faturaInicialCifrado: cifrado("fatura_inicial_cifrado"),
    faturaInicialVencimento: date("fatura_inicial_vencimento", { mode: "string" }),
    ...rastreio,
  },
  (t) => [index("conta_familia").on(t.familiaId)],
);

export const cartaoRepasse = mysqlTable(
  "cartao_repasse",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    contaId: char("conta_id", { length: 36 }).notNull(),
    membroId: char("membro_id", { length: 36 }).notNull(),
    limiteCifrado: cifrado("limite_cifrado").notNull(),
    ...rastreio,
  },
  (t) => [uniqueIndex("cartao_repasse_conta_membro").on(t.contaId, t.membroId)],
);

/**
 * Fatura já prevista de um cartão num mês (mês do vencimento): compras de antes do app,
 * informadas pelo valor que o banco mostra. Entra na fatura daquele mês e não é gasto.
 */
export const cartaoFaturaPrevista = mysqlTable(
  "cartao_fatura_prevista",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    contaId: char("conta_id", { length: 36 }).notNull(),
    mes: char("mes", { length: 7 }).notNull(),
    valorCifrado: cifrado("valor_cifrado").notNull(),
    ...rastreio,
  },
  (t) => [uniqueIndex("cartao_fatura_prevista_conta_mes").on(t.contaId, t.mes)],
);

export const lancamento = mysqlTable(
  "lancamento",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    membroId: char("membro_id", { length: 36 }).notNull(),
    tipo: mysqlEnum("tipo", TIPOS_LANCAMENTO).notNull(),
    valorCifrado: cifrado("valor_cifrado").notNull(),
    data: date("data", { mode: "string" }).notNull(),
    descricaoCifrado: cifrado("descricao_cifrado"),
    favorecidoCifrado: cifrado("favorecido_cifrado"),
    categoriaId: char("categoria_id", { length: 36 }),
    contaId: char("conta_id", { length: 36 }),
    contaDestinoId: char("conta_destino_id", { length: 36 }),
    escopo: mysqlEnum("escopo", ESCOPOS).notNull(),
    metodo: mysqlEnum("metodo", METODOS),
    pagoPorMembroId: char("pago_por_membro_id", { length: 36 }),
    origem: mysqlEnum("origem", ORIGENS).notNull(),
    parcelaNumero: int("parcela_numero"),
    parcelaTotal: int("parcela_total"),
    grupoId: char("grupo_id", { length: 36 }),
    contaPagarId: char("conta_pagar_id", { length: 36 }),
    ...rastreio,
  },
  (t) => [
    index("lancamento_familia_data").on(t.familiaId, t.data),
    index("lancamento_conta").on(t.contaId),
    index("lancamento_conta_destino").on(t.contaDestinoId),
    index("lancamento_grupo").on(t.grupoId),
  ],
);

export const contaPagar = mysqlTable(
  "conta_pagar",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    membroId: char("membro_id", { length: 36 }).notNull(),
    descricaoCifrado: cifrado("descricao_cifrado").notNull(),
    favorecidoCifrado: cifrado("favorecido_cifrado"),
    categoriaId: char("categoria_id", { length: 36 }),
    /** Nulo = valor a definir. */
    valorCifrado: cifrado("valor_cifrado"),
    vencimento: date("vencimento", { mode: "string" }).notNull(),
    status: mysqlEnum("status", STATUS_CONTA_PAGAR).notNull().default("pendente"),
    recorrencia: mysqlEnum("recorrencia", RECORRENCIAS).notNull().default("nenhuma"),
    grupoId: char("grupo_id", { length: 36 }),
    parcelaNumero: int("parcela_numero"),
    parcelaTotal: int("parcela_total"),
    contaId: char("conta_id", { length: 36 }),
    metodo: mysqlEnum("metodo", METODOS),
    pagoPorMembroId: char("pago_por_membro_id", { length: 36 }),
    escopo: mysqlEnum("escopo", ESCOPOS).notNull(),
    lancamentoId: char("lancamento_id", { length: 36 }),
    lembreteDias: int("lembrete_dias").notNull().default(2),
    /** Vencimento gerado por um compromisso: ciclo (renovação) e número dentro do ciclo. */
    compromissoId: char("compromisso_id", { length: 36 }),
    ciclo: int("ciclo"),
    /** Fatura de cartão: o cartão e o mês do vencimento (AAAA-MM). O valor vem das compras. */
    cartaoId: char("cartao_id", { length: 36 }),
    faturaMes: char("fatura_mes", { length: 7 }),
    ...rastreio,
  },
  (t) => [
    index("conta_pagar_familia_vencimento").on(t.familiaId, t.vencimento),
    index("conta_pagar_grupo").on(t.grupoId),
    // Geração idempotente: o mesmo vencimento de um compromisso nunca é criado duas vezes.
    uniqueIndex("conta_pagar_compromisso_unico").on(t.compromissoId, t.ciclo, t.parcelaNumero),
    uniqueIndex("conta_pagar_fatura_unica").on(t.cartaoId, t.faturaMes),
  ],
);

/** O que se paga: regras de prazo, renovação e valor. Cada data a pagar é uma `conta_pagar`. */
export const compromisso = mysqlTable(
  "compromisso",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    membroId: char("membro_id", { length: 36 }).notNull(),
    descricaoCifrado: cifrado("descricao_cifrado").notNull(),
    favorecidoCifrado: cifrado("favorecido_cifrado"),
    categoriaId: char("categoria_id", { length: 36 }),
    /** Valor atual de cada vencimento. Nulo = a definir. */
    valorCifrado: cifrado("valor_cifrado"),
    tipo: mysqlEnum("tipo", TIPOS_COMPROMISSO).notNull(),
    periodicidade: mysqlEnum("periodicidade", PERIODICIDADES).notNull().default("mensal"),
    /** Vencimentos por ciclo (parcelado: total; recorrente com prazo: duração). Nulo = sem prazo. */
    parcelas: int("parcelas"),
    aoTerminar: mysqlEnum("ao_terminar", AO_TERMINAR).notNull().default("encerrar"),
    ciclo: int("ciclo").notNull().default(1),
    /** Âncora das datas: data do vencimento número `ancoraNumero` (contado desde o 1º de todos). */
    inicio: date("inicio", { mode: "string" }).notNull(),
    /** Qual vencimento cai em `inicio` (1 = o primeiro). Muda quando a data é remarcada. */
    ancoraNumero: int("ancora_numero").notNull().default(1),
    /** Data do cadastro: vencimentos antes dela não são criados. */
    gerarDesde: date("gerar_desde", { mode: "string" }).notNull(),
    inicioCiclo: date("inicio_ciclo", { mode: "string" }).notNull(),
    /** Renovou com reajuste e o valor novo ainda não foi informado. */
    precisaValor: boolean("precisa_valor").notNull().default(false),
    status: mysqlEnum("status", STATUS_COMPROMISSO).notNull().default("ativo"),
    contaId: char("conta_id", { length: 36 }),
    metodo: mysqlEnum("metodo", METODOS),
    pagoPorMembroId: char("pago_por_membro_id", { length: 36 }),
    escopo: mysqlEnum("escopo", ESCOPOS).notNull(),
    lembreteDias: int("lembrete_dias").notNull().default(2),
    ...rastreio,
  },
  (t) => [index("compromisso_familia").on(t.familiaId, t.status)],
);

/** Histórico de valores de um compromisso (reajustes). */
export const compromissoValor = mysqlTable(
  "compromisso_valor",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    compromissoId: char("compromisso_id", { length: 36 }).notNull(),
    ciclo: int("ciclo").notNull(),
    desde: date("desde", { mode: "string" }).notNull(),
    valorCifrado: cifrado("valor_cifrado").notNull(),
    ...rastreio,
  },
  (t) => [index("compromisso_valor_compromisso").on(t.compromissoId)],
);

export const sugestao = mysqlTable(
  "sugestao",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    membroId: char("membro_id", { length: 36 }).notNull(),
    banco: mysqlEnum("banco", BANCOS).notNull(),
    tipo: mysqlEnum("tipo", TIPOS_CATEGORIA).notNull(),
    valorCifrado: cifrado("valor_cifrado").notNull(),
    estabelecimentoCifrado: cifrado("estabelecimento_cifrado").notNull(),
    dataHora: quando("data_hora").notNull(),
    contaId: char("conta_id", { length: 36 }),
    status: mysqlEnum("status", STATUS_SUGESTAO).notNull().default("pendente"),
    lancamentoId: char("lancamento_id", { length: 36 }),
    contaPagarId: char("conta_pagar_id", { length: 36 }),
    /** HMAC de banco + valor + janela de 10 min + conta: a mesma notificação não vira duas. */
    chaveDedup: char("chave_dedup", { length: 64 }).notNull(),
    ...rastreio,
  },
  (t) => [
    uniqueIndex("sugestao_familia_dedup").on(t.familiaId, t.chaveDedup),
    index("sugestao_familia_status").on(t.familiaId, t.status),
  ],
);

// ---------------------------------------------------------------- fitness

/** Tipos de registro do Fitness (todos ficam em `fitness_registro`). */
export const TIPOS_FITNESS = [
  "perfil",
  "medida",
  "exercicio",
  "ficha",
  "sessao",
  "alimento",
  "diario",
  "receita",
  "plano",
  "agua",
] as const;
export type TipoFitness = (typeof TIPOS_FITNESS)[number];

/**
 * Dados de fitness de uma pessoa (dado de saúde, LGPD): todo o conteúdo fica em `dados_cifrado`
 * (JSON cifrado com AAD). Só `data` e `chave` ficam em claro, para filtrar e garantir unicidade.
 * Só a própria pessoa lê e escreve (nem o admin da família).
 */
export const fitnessRegistro = mysqlTable(
  "fitness_registro",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    membroId: char("membro_id", { length: 36 }).notNull(),
    tipo: mysqlEnum("tipo", TIPOS_FITNESS).notNull(),
    /** Dia a que o registro se refere (`AAAA-MM-DD`), quando houver. */
    data: date("data", { mode: "string" }),
    /** Unicidade por pessoa e tipo (perfil: "perfil"; água: a data). Nulo = sem restrição. */
    chave: varchar("chave", { length: 40 }),
    dadosCifrado: cifrado("dados_cifrado", { tamanho: "medio" }).notNull(),
    ...rastreio,
  },
  (t) => [
    index("fitness_registro_membro").on(t.membroId, t.tipo, t.data),
    uniqueIndex("fitness_registro_chave").on(t.membroId, t.tipo, t.chave),
  ],
);

/**
 * Tabela TACO (Tabela Brasileira de Composição de Alimentos, 4ª ed., NEPA/Unicamp, 2011):
 * dado público de referência, igual para todos, sem cifra. Valores por 100 g.
 * Carregada pela migração `*_taco` (gerada por `scripts/taco/gerar-sql.mjs`).
 */
export const alimentoTaco = mysqlTable(
  "alimento_taco",
  {
    id: int("id").primaryKey(),
    grupo: varchar("grupo", { length: 60 }).notNull(),
    nome: varchar("nome", { length: 200 }).notNull(),
    /** Nome sem acento e em minúsculas, para a busca. */
    nomeBusca: varchar("nome_busca", { length: 200 }).notNull(),
    kcal: double("kcal").notNull(),
    proteinaG: double("proteina_g"),
    carboidratoG: double("carboidrato_g"),
    gorduraG: double("gordura_g"),
    fibraG: double("fibra_g"),
    sodioMg: double("sodio_mg"),
  },
  (t) => [index("alimento_taco_busca").on(t.nomeBusca)],
);

// ---------------------------------------------------------------- tarefas

/** Lista de tarefas: da família (todos veem) ou individual (dono + quem o vê). */
export const tarefaLista = mysqlTable(
  "tarefa_lista",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    membroId: char("membro_id", { length: 36 }).notNull(),
    escopo: mysqlEnum("escopo", ESCOPOS).notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    icone: varchar("icone", { length: 40 }).notNull().default("list"),
    cor: varchar("cor", { length: 9 }).notNull().default("#007aff"),
    visao: mysqlEnum("visao", VISOES_LISTA).notNull().default("lista"),
    ordem: int("ordem").notNull().default(0),
    ...rastreio,
  },
  (t) => [index("tarefa_lista_familia").on(t.familiaId)],
);

/** Coluna do kanban de uma lista. `concluida`: mover para ela conclui a tarefa. */
export const tarefaColuna = mysqlTable(
  "tarefa_coluna",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    listaId: char("lista_id", { length: 36 }).notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    ordem: int("ordem").notNull().default(0),
    concluida: boolean("concluida").notNull().default(false),
    ...rastreio,
  },
  (t) => [index("tarefa_coluna_lista").on(t.listaId)],
);

/** Etiqueta (#casa), da família. */
export const tarefaEtiqueta = mysqlTable(
  "tarefa_etiqueta",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    cor: varchar("cor", { length: 9 }).notNull().default("#8e8e93"),
    ...rastreio,
  },
  (t) => [index("tarefa_etiqueta_familia").on(t.familiaId)],
);

export const tarefa = mysqlTable(
  "tarefa",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    /** Quem criou (dono). */
    membroId: char("membro_id", { length: 36 }).notNull(),
    /** Vale quando a tarefa não está numa lista (caixa de entrada). Na lista, vale a da lista. */
    escopo: mysqlEnum("escopo", ESCOPOS).notNull(),
    /** Nulo = caixa de entrada. */
    listaId: char("lista_id", { length: 36 }),
    colunaId: char("coluna_id", { length: 36 }),
    /** Ids de `membro`. Um concluir conclui para todos. */
    responsaveis: json("responsaveis").$type<string[]>().notNull(),
    /** `mercado`: itens com produto, quantidade e quem pega. */
    tipo: mysqlEnum("tipo", TIPOS_TAREFA).notNull().default("comum"),
    tituloCifrado: cifrado("titulo_cifrado").notNull(),
    notasCifrado: cifrado("notas_cifrado", { tamanho: "medio" }),
    prazo: date("prazo", { mode: "string" }),
    /** "HH:MM" ou nulo (o dia todo). */
    hora: char("hora", { length: 5 }),
    prioridade: mysqlEnum("prioridade", PRIORIDADES).notNull().default("nenhuma"),
    /** Ids de `tarefa_etiqueta`. */
    etiquetas: json("etiquetas").$type<string[]>().notNull(),
    repeticao: json("repeticao").$type<Repeticao | null>(),
    /** Minutos antes do prazo (sem hora: antes das 8h do dia). Nulo = sem lembrete. */
    lembreteMinutos: int("lembrete_minutos"),
    status: mysqlEnum("status", STATUS_TAREFA).notNull().default("aberta"),
    concluidaEm: quando("concluida_em"),
    concluidaPorMembroId: char("concluida_por_membro_id", { length: 36 }),
    /** Primeira tarefa da série (rotinas): junta o histórico das repetições. */
    serieId: char("serie_id", { length: 36 }).notNull(),
    /** Repetição criada ao concluir esta (para desfazer). */
    proximaId: char("proxima_id", { length: 36 }),
    ordem: int("ordem").notNull().default(0),
    ...rastreio,
  },
  (t) => [
    index("tarefa_familia_status").on(t.familiaId, t.status),
    index("tarefa_lista").on(t.listaId),
    index("tarefa_serie").on(t.serieId),
  ],
);

/** Item do checklist de uma tarefa (no mercado: produto, quantidade e quem pega). */
export const tarefaItem = mysqlTable(
  "tarefa_item",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    tarefaId: char("tarefa_id", { length: 36 }).notNull(),
    textoCifrado: cifrado("texto_cifrado").notNull(),
    feito: boolean("feito").notNull().default(false),
    ordem: int("ordem").notNull().default(0),
    produtoId: char("produto_id", { length: 36 }),
    quantidade: double("quantidade"),
    unidade: mysqlEnum("unidade", UNIDADES_MERCADO),
    /** Quem pega no mercado (membro). */
    responsavelId: char("responsavel_id", { length: 36 }),
    ...rastreio,
  },
  (t) => [index("tarefa_item_tarefa").on(t.tarefaId)],
);

// ---------------------------------------------------------------- mercado (cadastro da família)

export const mercadoCategoria = mysqlTable(
  "mercado_categoria",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    ordem: int("ordem").notNull().default(0),
    ...rastreio,
  },
  (t) => [index("mercado_categoria_familia").on(t.familiaId)],
);

export const mercadoProduto = mysqlTable(
  "mercado_produto",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    categoriaId: char("categoria_id", { length: 36 }),
    unidade: mysqlEnum("unidade", UNIDADES_MERCADO).notNull().default("un"),
    /** Ícone escolhido pela família (chave do catálogo do app); nulo = o app escolhe pelo nome. */
    iconeCifrado: cifrado("icone_cifrado"),
    ...rastreio,
  },
  (t) => [index("mercado_produto_familia").on(t.familiaId)],
);

/** Lista de compras salva ("Mercado do mês"). */
export const mercadoLista = mysqlTable(
  "mercado_lista",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    nomeCifrado: cifrado("nome_cifrado").notNull(),
    ...rastreio,
  },
  (t) => [index("mercado_lista_familia").on(t.familiaId)],
);

export const mercadoListaItem = mysqlTable(
  "mercado_lista_item",
  {
    id: id(),
    familiaId: char("familia_id", { length: 36 }).notNull(),
    listaId: char("lista_id", { length: 36 }).notNull(),
    produtoId: char("produto_id", { length: 36 }).notNull(),
    quantidade: double("quantidade").notNull().default(1),
    unidade: mysqlEnum("unidade", UNIDADES_MERCADO).notNull().default("un"),
    ordem: int("ordem").notNull().default(0),
    ...rastreio,
  },
  (t) => [index("mercado_lista_item_lista").on(t.listaId)],
);
