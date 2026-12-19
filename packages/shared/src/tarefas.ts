import { z } from "zod";

/**
 * Listas fixas do módulo de tarefas. A API mantém uma cópia em
 * `apps/api/src/modulos/tarefas/listas.ts` (um teste garante que as duas são iguais).
 */
export const PRIORIDADES = ["nenhuma", "baixa", "media", "alta"] as const;
export type Prioridade = (typeof PRIORIDADES)[number];
export const prioridadeSchema = z.enum(PRIORIDADES);

export const STATUS_TAREFA = ["aberta", "concluida", "pulada"] as const;
export type StatusTarefa = (typeof STATUS_TAREFA)[number];

export const VISOES_LISTA = ["lista", "kanban"] as const;
export type VisaoLista = (typeof VISOES_LISTA)[number];

export const TIPOS_REPETICAO = ["diaria", "semanal", "mensal", "anual"] as const;
export type TipoRepeticao = (typeof TIPOS_REPETICAO)[number];

/** Pela data prevista (lixo toda terça) ou a partir de quando foi concluída (regar 3 dias depois). */
export const BASES_REPETICAO = ["prevista", "conclusao"] as const;
export type BaseRepeticao = (typeof BASES_REPETICAO)[number];

/** Tarefa comum ou de mercado (itens com produto, quantidade e quem pega). */
export const TIPOS_TAREFA = ["comum", "mercado"] as const;
export type TipoTarefa = (typeof TIPOS_TAREFA)[number];

export const UNIDADES_MERCADO = ["un", "kg", "g", "L", "ml", "pct", "cx", "dz"] as const;
export type UnidadeMercado = (typeof UNIDADES_MERCADO)[number];

// ---------------------------------------------------------------- captura rápida

export type MembroCaptura = { id: string; nome: string };
export type Captura = {
  titulo: string;
  prazo: string | null;
  hora: string | null;
  prioridade: Prioridade;
  etiquetas: string[];
  /** Ids dos membros citados com `@nome`, sem repetir. */
  responsaveis: string[];
};

/** Minúsculas e sem acento: "Sâmila" → "samila". */
export function normalizar(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const DIAS_SEMANA: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
};
const PRIORIDADE_TEXTO: Record<string, Prioridade> = {
  alta: "alta",
  media: "media",
  baixa: "baixa",
};
/** Palavras de ligação que somem junto com a data/hora logo depois delas ("na sexta", "às 9h"). */
const LIGACOES = new Set(["na", "no", "em", "as", "a", "ate", "para", "pra", "pro"]);

function iso(a: number, m: number, d: number): string {
  return `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function partes(data: string): [number, number, number] {
  return data.split("-").map(Number) as [number, number, number];
}

function somarDias(data: string, dias: number): string {
  const [a, m, d] = partes(data);
  const t = new Date(Date.UTC(a, m - 1, d + dias));
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

function ultimoDia(a: number, m: number): number {
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

function diaDaSemana(data: string): number {
  const [a, m, d] = partes(data);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

function dataValida(a: number, m: number, d: number): boolean {
  return m >= 1 && m <= 12 && d >= 1 && d <= ultimoDia(a, m);
}

/**
 * Lê uma linha em português e separa o que é data, hora, prioridade, etiquetas e responsável.
 * Ex.: `pagar luz amanhã 9h #casa !alta @Samila`. O que não entende fica no título.
 * `hoje` é `AAAA-MM-DD` (no fuso de quem digita).
 */
export function interpretarCaptura(
  texto: string,
  opcoes: { hoje: string; membros?: MembroCaptura[] },
): Captura {
  const { hoje } = opcoes;
  const tokens = texto.trim().split(/\s+/).filter(Boolean);
  const n = tokens.map(normalizar);
  const usado = tokens.map(() => false);
  let prazo: string | null = null;
  let hora: string | null = null;
  let prioridade: Prioridade = "nenhuma";
  const etiquetas: string[] = [];
  const responsaveis: string[] = [];

  /** Marca tokens [i, j) como usados e leva junto uma palavra de ligação logo antes. */
  const consumir = (i: number, j: number) => {
    for (let k = i; k < j; k++) usado[k] = true;
    if (i > 0 && !usado[i - 1] && LIGACOES.has(n[i - 1]!)) usado[i - 1] = true;
  };

  for (let i = 0; i < tokens.length; i++) {
    if (usado[i]) continue;
    const t = n[i]!;
    const original = tokens[i]!;

    if (original.startsWith("#") && original.length > 1) {
      etiquetas.push(original.slice(1));
      usado[i] = true;
      continue;
    }
    if (original.startsWith("!") && PRIORIDADE_TEXTO[t.slice(1)]) {
      prioridade = PRIORIDADE_TEXTO[t.slice(1)]!;
      usado[i] = true;
      continue;
    }
    if (original.startsWith("@") && opcoes.membros) {
      const alvo = t.slice(1);
      const m = opcoes.membros.find((x) => normalizar(x.nome).split(/\s+/)[0] === alvo);
      if (m) {
        if (!responsaveis.includes(m.id)) responsaveis.push(m.id);
        usado[i] = true;
      }
      continue;
    }
    if (prazo === null) {
      if (t === "hoje") {
        prazo = hoje;
        consumir(i, i + 1);
        continue;
      }
      if (t === "amanha") {
        if (i >= 2 && n[i - 2] === "depois" && n[i - 1] === "de" && !usado[i - 2]) {
          prazo = somarDias(hoje, 2);
          consumir(i - 2, i + 1);
        } else {
          prazo = somarDias(hoje, 1);
          consumir(i, i + 1);
        }
        continue;
      }
      const semana = t.replace(/-feira$/, "");
      if (semana in DIAS_SEMANA) {
        const alvo = DIAS_SEMANA[semana]!;
        prazo = somarDias(hoje, (alvo - diaDaSemana(hoje) + 7) % 7);
        consumir(i, i + 1);
        continue;
      }
      if (t === "dia" && /^\d{1,2}$/.test(n[i + 1] ?? "")) {
        const d = Number(n[i + 1]);
        if (d >= 1 && d <= 31) {
          let [a, m] = partes(hoje);
          const [, , dh] = partes(hoje);
          if (d < dh) {
            m++;
            if (m > 12) {
              m = 1;
              a++;
            }
          }
          prazo = iso(a, m, Math.min(d, ultimoDia(a, m)));
          consumir(i, i + 2);
          continue;
        }
      }
      const dm = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(t);
      if (dm) {
        const d = Number(dm[1]);
        const m = Number(dm[2]);
        const [ah] = partes(hoje);
        let a = dm[3] ? Number(dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : ah;
        if (dataValida(a, m, d) || (!dm[3] && dataValida(a + 1, m, d))) {
          if (!dm[3] && (!dataValida(a, m, d) || iso(a, m, d) < hoje)) a++;
          if (dataValida(a, m, d)) {
            prazo = iso(a, m, d);
            consumir(i, i + 1);
            continue;
          }
        }
      }
      if (
        (t === "em" || t === "daqui") &&
        /^\d{1,3}$/.test(n[i + 1] ?? "") &&
        /^dias?$/.test(n[i + 2] ?? "")
      ) {
        prazo = somarDias(hoje, Number(n[i + 1]));
        consumir(i, i + 3);
        continue;
      }
    }
    if (hora === null) {
      const h = /^(\d{1,2})(?:h(\d{2})?|:(\d{2}))$/.exec(t);
      if (h && (t.includes("h") || h[3] !== undefined)) {
        const hh = Number(h[1]);
        const mm = Number(h[2] ?? h[3] ?? 0);
        if (hh <= 23 && mm <= 59) {
          hora = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
          consumir(i, i + 1);
          continue;
        }
      }
    }
  }

  if (hora && !prazo) prazo = hoje;
  let titulo = tokens.filter((_, i) => !usado[i]).join(" ");
  if (!titulo) titulo = tokens.filter((t) => !/^[#!@]/.test(t)).join(" ") || texto.trim();
  return { titulo, prazo, hora, prioridade, etiquetas, responsaveis };
}
