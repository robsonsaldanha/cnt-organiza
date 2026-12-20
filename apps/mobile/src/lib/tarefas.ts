import type {
  BaseRepeticao,
  Prioridade,
  TipoRepeticao,
  TipoTarefa,
  UnidadeMercado,
} from "@organiza/shared/src/tarefas";
import { api } from "./api";

export type { Prioridade, TipoTarefa, UnidadeMercado };

export type Repeticao = {
  tipo: TipoRepeticao;
  aCada: number;
  dias?: number[];
  dia?: number;
  semana?: number;
  diaSemana?: number;
  base: BaseRepeticao;
};

export type Item = {
  id: string;
  texto: string;
  feito: boolean;
  ordem: number;
  /** Mercado: produto do cadastro, quantidade, unidade e quem pega. */
  produtoId: string | null;
  quantidade: number | null;
  unidade: UnidadeMercado | null;
  responsavelId: string | null;
};

/** Item na criação: texto (checklist) ou, no mercado, com quantidade e quem pega. */
export type ItemNovo = {
  texto?: string;
  produtoId?: string;
  quantidade?: number | null;
  unidade?: UnidadeMercado | null;
  responsavelId?: string | null;
};

export type Tarefa = {
  id: string;
  titulo: string;
  notas: string | null;
  membroId: string;
  escopo: "familia" | "individual";
  listaId: string | null;
  colunaId: string | null;
  tipo: TipoTarefa;
  responsaveis: string[];
  prazo: string | null;
  hora: string | null;
  prioridade: Prioridade;
  etiquetas: string[];
  repeticao: Repeticao | null;
  lembreteMinutos: number | null;
  status: "aberta" | "concluida" | "pulada";
  concluidaEm: string | null;
  concluidaPorMembroId: string | null;
  serieId: string;
  proximaId: string | null;
  ordem: number;
  itens: Item[];
  podeEditar: boolean;
};

export type TarefaDetalhe = Tarefa & {
  historico: { id: string; prazo: string | null; status: string; concluidaEm: string | null }[];
  sequencia: { atual: number; melhor: number } | null;
};

export type Coluna = {
  id: string;
  listaId: string;
  nome: string;
  ordem: number;
  concluida: boolean;
};

export type Lista = {
  id: string;
  nome: string;
  membroId: string;
  escopo: "familia" | "individual";
  icone: string;
  cor: string;
  visao: "lista" | "kanban";
  ordem: number;
  colunas: Coluna[];
  abertas: number;
  podeEditar: boolean;
};

export type Etiqueta = { id: string; nome: string; cor: string; podeEditar?: boolean };
export type Membro = { id: string; nome: string; papel: string };

export type Relatorio = {
  inicio: string;
  porSemana: { inicio: string; concluidas: number }[];
  porPessoa: { membroId: string; concluidas: number }[];
  prazo: { noPrazo: number; atrasadas: number; semPrazo: number };
  porLista: { listaId: string | null; concluidas: number; abertas: number }[];
  porEtiqueta: { etiquetaId: string; concluidas: number; abertas: number }[];
  sequencias: { serieId: string; titulo: string; atual: number; melhor: number }[];
  paradas: { id: string; titulo: string; dias: number }[];
};

/** Corpo de criação/edição (o que a API aceita). */
export type DadosTarefa = Partial<{
  titulo: string;
  notas: string | null;
  listaId: string | null;
  colunaId: string | null;
  tipo: TipoTarefa;
  responsaveis: string[];
  prazo: string | null;
  hora: string | null;
  prioridade: Prioridade;
  etiquetas: string[];
  novasEtiquetas: string[];
  repeticao: Repeticao | null;
  lembreteMinutos: number | null;
  escopo: "familia" | "individual";
  itens: (string | ItemNovo)[];
}>;

const base = (fid: string) => `/api/familias/${fid}/tarefas`;

type Filtros = Partial<{
  status: "aberta" | "concluida" | "todas";
  q: string;
  listaId: string;
  responsavelId: string;
  etiquetaId: string;
  prioridade: Prioridade;
  limite: number;
}>;

function consulta(f: Filtros): string {
  const p = Object.entries(f)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
  return p.length ? `?${p.join("&")}` : "";
}

export const tarefas = {
  listar: (fid: string, f: Filtros = {}) => api<Tarefa[]>(`${base(fid)}${consulta(f)}`),
  ler: (fid: string, id: string) => api<TarefaDetalhe>(`${base(fid)}/${id}`),
  criar: (fid: string, d: DadosTarefa) => api<Tarefa>(base(fid), { corpo: d }),
  editar: (fid: string, id: string, d: DadosTarefa) =>
    api<Tarefa>(`${base(fid)}/${id}`, { metodo: "PATCH", corpo: d }),
  excluir: (fid: string, id: string) => api<void>(`${base(fid)}/${id}`, { metodo: "DELETE" }),
  concluir: (fid: string, id: string, levarPendentes = false) =>
    api<{ tarefa: Tarefa; proxima: Tarefa | null; levadosPara: string | null }>(
      `${base(fid)}/${id}/concluir`,
      { corpo: { levarPendentes } },
    ),
  pular: (fid: string, id: string) =>
    api<{ tarefa: Tarefa; proxima: Tarefa | null }>(`${base(fid)}/${id}/pular`, { corpo: {} }),
  reabrir: (fid: string, id: string) => api<Tarefa>(`${base(fid)}/${id}/reabrir`, { corpo: {} }),
  mover: (fid: string, id: string, colunaId: string) =>
    api<Tarefa>(`${base(fid)}/${id}/mover`, { corpo: { colunaId } }),
  novoItem: (fid: string, id: string, item: string | ItemNovo) =>
    api<Item>(`${base(fid)}/${id}/itens`, {
      corpo: typeof item === "string" ? { texto: item } : item,
    }),
  editarItem: (
    fid: string,
    id: string,
    d: Partial<
      Pick<Item, "texto" | "feito" | "ordem" | "quantidade" | "unidade" | "responsavelId">
    >,
  ) => api<Item>(`${base(fid)}/itens/${id}`, { metodo: "PATCH", corpo: d }),
  excluirItem: (fid: string, id: string) =>
    api<void>(`${base(fid)}/itens/${id}`, { metodo: "DELETE" }),
  relatorio: (fid: string, semanas = 8) =>
    api<Relatorio>(`${base(fid)}/relatorio?semanas=${semanas}`),

  listas: (fid: string) => api<Lista[]>(`${base(fid)}/listas`),
  criarLista: (
    fid: string,
    d: Partial<Pick<Lista, "nome" | "escopo" | "icone" | "cor" | "visao">>,
  ) => api<Lista>(`${base(fid)}/listas`, { corpo: d }),
  editarLista: (
    fid: string,
    id: string,
    d: Partial<Pick<Lista, "nome" | "escopo" | "icone" | "cor" | "visao" | "ordem">>,
  ) => api<Lista>(`${base(fid)}/listas/${id}`, { metodo: "PATCH", corpo: d }),
  excluirLista: (fid: string, id: string) =>
    api<void>(`${base(fid)}/listas/${id}`, { metodo: "DELETE" }),
  criarColuna: (fid: string, listaId: string, nome: string, concluida = false) =>
    api<Coluna>(`${base(fid)}/listas/${listaId}/colunas`, { corpo: { nome, concluida } }),
  editarColuna: (
    fid: string,
    id: string,
    d: Partial<Pick<Coluna, "nome" | "ordem" | "concluida">>,
  ) => api<Coluna>(`${base(fid)}/colunas/${id}`, { metodo: "PATCH", corpo: d }),
  excluirColuna: (fid: string, id: string) =>
    api<void>(`${base(fid)}/colunas/${id}`, { metodo: "DELETE" }),

  etiquetas: (fid: string) => api<Etiqueta[]>(`${base(fid)}/etiquetas`),
  editarEtiqueta: (fid: string, id: string, d: Partial<Pick<Etiqueta, "nome" | "cor">>) =>
    api<Etiqueta>(`${base(fid)}/etiquetas/${id}`, { metodo: "PATCH", corpo: d }),
  excluirEtiqueta: (fid: string, id: string) =>
    api<void>(`${base(fid)}/etiquetas/${id}`, { metodo: "DELETE" }),

  membros: (fid: string) => api<Membro[]>(`/api/familias/${fid}/membros`),
};

// ---------------------------------------------------------------- mercado (cadastro)

export type CategoriaMercado = { id: string; nome: string; ordem: number };
export type Produto = {
  id: string;
  nome: string;
  categoriaId: string | null;
  unidade: UnidadeMercado;
  /** Ícone escolhido (chave do catálogo); nulo = pelo nome. */
  icone: string | null;
};
export type ItemListaSalva = {
  id?: string;
  produtoId: string;
  quantidade: number;
  unidade: UnidadeMercado;
};
export type ListaSalva = { id: string; nome: string; itens: ItemListaSalva[] };
export type CadastroMercado = {
  categorias: CategoriaMercado[];
  produtos: Produto[];
  listas: ListaSalva[];
};

const baseMercado = (fid: string) => `/api/familias/${fid}/mercado`;

export const mercado = {
  cadastro: (fid: string) => api<CadastroMercado>(baseMercado(fid)),
  criarCategoria: (fid: string, nome: string) =>
    api<CategoriaMercado>(`${baseMercado(fid)}/categorias`, { corpo: { nome } }),
  editarCategoria: (
    fid: string,
    id: string,
    d: Partial<Pick<CategoriaMercado, "nome" | "ordem">>,
  ) => api<CategoriaMercado>(`${baseMercado(fid)}/categorias/${id}`, { metodo: "PATCH", corpo: d }),
  excluirCategoria: (fid: string, id: string) =>
    api<void>(`${baseMercado(fid)}/categorias/${id}`, { metodo: "DELETE" }),
  criarProduto: (fid: string, d: Pick<Produto, "nome"> & Partial<Omit<Produto, "id" | "nome">>) =>
    api<Produto>(`${baseMercado(fid)}/produtos`, { corpo: d }),
  editarProduto: (fid: string, id: string, d: Partial<Omit<Produto, "id">>) =>
    api<Produto>(`${baseMercado(fid)}/produtos/${id}`, { metodo: "PATCH", corpo: d }),
  excluirProduto: (fid: string, id: string) =>
    api<void>(`${baseMercado(fid)}/produtos/${id}`, { metodo: "DELETE" }),
  criarLista: (fid: string, d: { nome: string; itens: Omit<ItemListaSalva, "id">[] }) =>
    api<ListaSalva>(`${baseMercado(fid)}/listas`, { corpo: d }),
  editarLista: (
    fid: string,
    id: string,
    d: Partial<{ nome: string; itens: Omit<ItemListaSalva, "id">[] }>,
  ) => api<ListaSalva>(`${baseMercado(fid)}/listas/${id}`, { metodo: "PATCH", corpo: d }),
  excluirLista: (fid: string, id: string) =>
    api<void>(`${baseMercado(fid)}/listas/${id}`, { metodo: "DELETE" }),
};
