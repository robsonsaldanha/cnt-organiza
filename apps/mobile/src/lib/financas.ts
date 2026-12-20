import { api } from "./api";

export type TipoLanc = "despesa" | "receita" | "transferencia";
export type Escopo = "familia" | "individual";
export type Metodo = "pix" | "boleto" | "credito" | "debito" | "dinheiro" | "transferencia";
export type TipoConta = "corrente" | "poupanca" | "carteira" | "dinheiro" | "cartao_credito";
export type Banco = "nubank" | "itau" | "mercado_pago" | "c6" | "caixa" | "outro";

export type Categoria = {
  id: string;
  nome: string;
  tipo: "despesa" | "receita";
  icone?: string | null;
  cor?: string | null;
  ordem?: number;
};
export type Conta = {
  id: string;
  nome: string;
  tipo: TipoConta;
  banco: Banco;
  conjunta: boolean;
  donoMembroId: string;
  /** Nulos quando a pessoa só usa o cartão por repasse (`parcial`). */
  saldoInicialCentavos: number | null;
  saldoCentavos: number | null;
  limiteCentavos?: number | null;
  diaFechamento?: number | null;
  diaVencimento?: number | null;
  /** Cartão: fatura que já estava em aberto ao cadastrar e quando ela vence. */
  faturaInicialCentavos?: number | null;
  faturaInicialVencimento?: string | null;
  /** Cartão: faturas já previstas por mês do vencimento (compras de antes do app). */
  faturasPrevistas?: { mes: string; valorCentavos: number }[];
  /** Cartão: total de cada fatura (previsto + compras no app) e se já foi paga. */
  faturas?: { mes: string; valorCentavos: number; status: string }[];
  /** Cartão que faz parte de uma conta corrente (null = cartão avulso). */
  contaVinculadaId?: string | null;
  usadoNoMesCentavos?: number | null;
  repasses: { membroId: string; limiteCentavos: number; usadoNoMesCentavos: number }[];
  parcial: boolean;
};
export type Lancamento = {
  id: string;
  tipo: TipoLanc;
  valorCentavos: number;
  data: string;
  descricao: string | null;
  favorecido: string | null;
  categoriaId: string | null;
  contaId: string | null;
  contaDestinoId?: string | null;
  escopo: Escopo;
  metodo: Metodo | null;
  pagoPorMembroId?: string | null;
  membroId: string;
  origem: string;
  parcelaNumero?: number | null;
  parcelaTotal?: number | null;
};
export type ContaPagar = {
  id: string;
  descricao: string;
  favorecido: string | null;
  categoriaId: string | null;
  valorCentavos: number | null;
  vencimento: string;
  status: "pendente" | "paga" | "descartada";
  recorrencia: "nenhuma" | "mensal" | "anual";
  parcelaNumero?: number | null;
  parcelaTotal?: number | null;
  contaId: string | null;
  /** Fatura de cartão (gerada pelas compras): o cartão e o mês do vencimento. */
  cartaoId?: string | null;
  faturaMes?: string | null;
  metodo: Metodo | null;
  escopo: Escopo;
  /** Vencimento gerado por um compromisso. */
  compromissoId?: string | null;
};
export type TipoCompromisso = "unico" | "parcelado" | "recorrente";
export type AoTerminar = "encerrar" | "renovar" | "reajustar";
/** O que se paga (aluguel, internet, financiamento). Cada data a pagar é um vencimento. */
export type Compromisso = {
  id: string;
  descricao: string;
  favorecido: string | null;
  categoriaId: string | null;
  valorCentavos: number | null;
  tipo: TipoCompromisso;
  periodicidade: "mensal" | "anual";
  /** Vencimentos por ciclo; nulo = sem prazo. */
  parcelas: number | null;
  aoTerminar: AoTerminar;
  ciclo: number;
  inicioCiclo: string;
  fimCiclo: string | null;
  precisaValor: boolean;
  status: "ativo" | "encerrado";
  contaId: string | null;
  metodo: Metodo | null;
  membroId: string;
  escopo: Escopo;
  proximoVencimento?: string | null;
};
export type CompromissoDetalhe = Compromisso & {
  historico: { ciclo: number; desde: string; valorCentavos: number }[];
  vencimentos: ContaPagar[];
};
export type Totais = {
  entradasCentavos: number;
  saidasCentavos: number;
  porCategoria: {
    categoriaId: string | null;
    tipo: "despesa" | "receita";
    totalCentavos: number;
  }[];
};
export type Resumo = {
  familia: Totais;
  individual: Totais;
  aPagar: { totalCentavos: number; quantidade: number; semValor: number };
  atrasadas: { totalCentavos: number; quantidade: number };
  faturas: {
    contaId: string;
    nome: string;
    totalCentavos: number;
    limiteCentavos: number | null;
    diaVencimento: number | null;
  }[];
  contas: { id: string; nome: string; saldoCentavos: number; tipo: TipoConta }[];
};

export const NOMES_METODO: Record<Metodo, string> = {
  pix: "Pix",
  boleto: "Boleto",
  credito: "Crédito",
  debito: "Débito",
  dinheiro: "Dinheiro",
  transferencia: "Transferência",
};
export const NOMES_TIPO_CONTA: Record<TipoConta, string> = {
  corrente: "Conta corrente",
  poupanca: "Poupança",
  carteira: "Carteira digital",
  dinheiro: "Dinheiro",
  cartao_credito: "Cartão de crédito",
};
export const NOMES_BANCO: Record<Banco, string> = {
  nubank: "Nubank",
  itau: "Itaú",
  mercado_pago: "Mercado Pago",
  c6: "C6 Bank",
  caixa: "Caixa",
  outro: "Outro",
};
export const CORES_BANCO: Record<Banco, string> = {
  nubank: "#820ad1",
  itau: "#ec7000",
  mercado_pago: "#00a6e6",
  c6: "#242424",
  caixa: "#005ca9",
  outro: "#8e8e93",
};

const base = (fid: string) => `/api/familias/${fid}`;

export const financas = {
  categorias: (fid: string) => api<Categoria[]>(`${base(fid)}/categorias`),
  contas: (fid: string) => api<Conta[]>(`${base(fid)}/contas`),
  lancamentos: (fid: string, mes: string) =>
    api<Lancamento[]>(`${base(fid)}/lancamentos?mes=${mes}`),
  contasPagar: (fid: string, mes: string) =>
    api<ContaPagar[]>(`${base(fid)}/contas-pagar?mes=${mes}`),
  atrasadas: (fid: string) => api<ContaPagar[]>(`${base(fid)}/contas-pagar/atrasadas`),
  compromissos: (fid: string) => api<Compromisso[]>(`${base(fid)}/compromissos`),
  compromisso: (fid: string, id: string) =>
    api<CompromissoDetalhe>(`${base(fid)}/compromissos/${id}`),
  resumo: (fid: string, mes: string) => api<Resumo>(`${base(fid)}/resumo?mes=${mes}`),
  base,
};
