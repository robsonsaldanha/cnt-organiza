import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  customType,
  datetime,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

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
