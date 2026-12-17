import { z } from "zod";
import type { TipoFitness } from "../../db/schema.js";

/**
 * Formato de cada tipo de registro do Fitness. O conteúdo é cifrado inteiro; aqui só se garante
 * que é bem formado e tem limites sãos. Listas fixas: espelho de `packages/shared/src/fitness/`
 * (`test/fitness-listas.test.ts` garante que ficam iguais).
 */
export const SEXOS = ["masculino", "feminino"] as const;
export const ATIVIDADES = ["sedentario", "leve", "moderado", "intenso", "muito_intenso"] as const;
export const OBJETIVOS = ["perder", "manter", "ganhar", "recompor"] as const;
export const RITMOS = ["lento", "moderado", "rapido"] as const;
export const EXPERIENCIAS = ["iniciante", "intermediario", "avancado"] as const;
export const LOCAIS = ["academia", "casa_halteres", "peso_corpo"] as const;
export const LIMITACOES = [
  "joelho",
  "ombro",
  "lombar",
  "punho",
  "cotovelo",
  "quadril",
  "tornozelo",
  "pescoco",
] as const;
export const GRUPOS = [
  "peito",
  "costas",
  "ombros",
  "biceps",
  "triceps",
  "antebraco",
  "quadriceps",
  "posterior",
  "gluteos",
  "panturrilha",
  "abdomen",
  "lombar",
  "corpo_todo",
  "cardio",
] as const;
export const EQUIPAMENTOS = [
  "barra",
  "halter",
  "maquina",
  "polia",
  "peso_corpo",
  "kettlebell",
  "elastico",
  "banco",
  "outro",
] as const;
export const MECANICAS = ["composto", "isolado"] as const;
export const FONTES_ALIMENTO = ["taco", "proprio", "receita"] as const;

/** Menor meta de calorias aceita (a mesma que o app sugere). */
export const PISO_KCAL = { feminino: 1200, masculino: 1500 } as const;

const texto = (max: number) => z.string().trim().min(1).max(max);
const textoOpc = (max: number) => z.string().trim().max(max).nullish();
const num = (min: number, max: number) => z.number().min(min).max(max);
const inteiro = (min: number, max: number) => z.number().int().min(min).max(max);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** Id de exercício: da biblioteca (slug) ou próprio (UUID). */
const idExercicio = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(60);

function dataValida(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const dataSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(dataValida);

const nutrientes = {
  kcal: num(0, 20_000),
  proteinaG: num(0, 2_000),
  carboidratoG: num(0, 2_000),
  gorduraG: num(0, 2_000),
  fibraG: num(0, 500).nullish(),
  sodioMg: num(0, 100_000).nullish(),
};

const refAlimento = z.object({
  fonte: z.enum(FONTES_ALIMENTO),
  id: z.string().min(1).max(36),
});

const itemComida = z.object({
  ref: refAlimento,
  nome: texto(200),
  gramas: num(0.1, 10_000),
  medida: z.object({ nome: texto(60), quantidade: num(0.01, 1_000) }).nullish(),
  ...nutrientes,
});

export const perfilSchema = z
  .object({
    sexo: z.enum(SEXOS),
    nascimento: dataSchema,
    alturaCm: num(100, 250),
    pesoKg: num(25, 400),
    atividade: z.enum(ATIVIDADES),
    objetivo: z.enum(OBJETIVOS),
    ritmo: z.enum(RITMOS),
    experiencia: z.enum(EXPERIENCIAS),
    diasSemana: inteiro(1, 7),
    minutosTreino: inteiro(15, 240),
    local: z.enum(LOCAIS),
    limitacoes: z.array(z.enum(LIMITACOES)).max(LIMITACOES.length).default([]),
    manual: z
      .object({
        kcal: inteiro(800, 10_000).nullish(),
        proteinaG: inteiro(0, 1_000).nullish(),
        carboidratoG: inteiro(0, 2_000).nullish(),
        gorduraG: inteiro(0, 1_000).nullish(),
        aguaMl: inteiro(500, 10_000).nullish(),
      })
      .nullish(),
    /** Soma as calorias do treino à meta do dia. */
    somarTreino: z.boolean().default(false),
    fichaAtivaId: z.string().length(36).nullish(),
    refeicoes: z
      .array(
        z.object({
          id: z
            .string()
            .regex(/^[a-z0-9_]+$/)
            .max(30),
          nome: texto(40),
        }),
      )
      .min(1)
      .max(10)
      .nullish(),
    favoritos: z.array(refAlimento).max(200).nullish(),
    lembretes: z
      .object({
        treino: z
          .object({ ativo: z.boolean(), hora, dias: z.array(inteiro(0, 6)).max(7) })
          .nullish(),
        refeicoes: z.object({ ativo: z.boolean(), horarios: z.array(hora).max(10) }).nullish(),
        agua: z
          .object({ ativo: z.boolean(), de: hora, ate: hora, intervaloMin: inteiro(30, 240) })
          .nullish(),
        pesagem: z.object({ ativo: z.boolean(), diaSemana: inteiro(0, 6), hora }).nullish(),
      })
      .nullish(),
    /** Quando a pessoa leu e aceitou o aviso de saúde (ISO). */
    avisoAceitoEm: z.string().max(40).nullish(),
  })
  .superRefine((p, ctx) => {
    const kcal = p.manual?.kcal;
    if (kcal != null && kcal < PISO_KCAL[p.sexo])
      ctx.addIssue({
        code: "custom",
        path: ["manual", "kcal"],
        message: `A meta mínima é ${PISO_KCAL[p.sexo]} kcal.`,
      });
  });

const medidaSchema = z
  .object({
    pesoKg: num(25, 400).nullish(),
    cinturaCm: num(30, 300).nullish(),
    quadrilCm: num(30, 300).nullish(),
    peitoCm: num(30, 300).nullish(),
    bracoCm: num(10, 100).nullish(),
    coxaCm: num(20, 150).nullish(),
    pescocoCm: num(15, 80).nullish(),
    gorduraPct: num(2, 70).nullish(),
    obs: textoOpc(500),
  })
  .refine((m) => Object.entries(m).some(([k, v]) => k !== "obs" && v != null), {
    message: "Informe ao menos uma medida.",
  });

const exercicioSchema = z.object({
  nome: texto(80),
  grupo: z.enum(GRUPOS),
  secundarios: z.array(z.enum(GRUPOS)).max(6).default([]),
  equipamento: z.enum(EQUIPAMENTOS),
  mecanica: z.enum(MECANICAS),
  instrucoes: textoOpc(2000),
  dicas: textoOpc(1000),
});

const itemFicha = z.object({
  exercicioId: idExercicio,
  nome: texto(80),
  grupo: z.enum(GRUPOS).nullish(),
  mecanica: z.enum(MECANICAS).nullish(),
  series: inteiro(1, 12),
  repMin: inteiro(1, 100),
  repMax: inteiro(1, 100),
  cargaKg: num(0, 1_000).nullish(),
  descansoSeg: inteiro(0, 900),
  obs: textoOpc(300),
  /** Itens com o mesmo número formam um bi-set. */
  biSet: inteiro(1, 50).nullish(),
});

const fichaSchema = z.object({
  nome: texto(60),
  descricao: textoOpc(300),
  dias: z
    .array(
      z.object({
        nome: texto(40),
        foco: textoOpc(80),
        itens: z.array(itemFicha).max(30),
        cardio: z.object({ atividade: texto(40), minutos: inteiro(1, 240) }).nullish(),
      }),
    )
    .min(1)
    .max(7),
});

const sessaoSchema = z.object({
  fichaId: z.string().length(36).nullish(),
  diaIndice: inteiro(0, 6).nullish(),
  nomeDia: textoOpc(60),
  inicio: z.string().max(40).nullish(),
  duracaoSeg: inteiro(0, 6 * 3600),
  exercicios: z
    .array(
      z.object({
        exercicioId: idExercicio,
        nome: texto(80),
        grupo: z.enum(GRUPOS).nullish(),
        mecanica: z.enum(MECANICAS).nullish(),
        repMax: inteiro(1, 100).nullish(),
        series: z
          .array(z.object({ cargaKg: num(0, 1_000), reps: inteiro(0, 200), feita: z.boolean() }))
          .max(20),
      }),
    )
    .max(30),
  cardio: z
    .array(z.object({ atividade: texto(40), minutos: inteiro(1, 600), kcal: inteiro(0, 5_000) }))
    .max(10)
    .default([]),
  kcal: inteiro(0, 10_000).default(0),
  volumeKg: num(0, 1_000_000).default(0),
  obs: textoOpc(1000),
});

const alimentoSchema = z.object({
  nome: texto(120),
  /** Valores por 100 g. */
  ...nutrientes,
  medidas: z
    .array(z.object({ nome: texto(60), gramas: num(0.1, 5_000) }))
    .max(20)
    .default([]),
});

const diarioSchema = itemComida.extend({
  refeicao: z
    .string()
    .regex(/^[a-z0-9_]+$/)
    .max(30),
});

const receitaSchema = z.object({
  nome: texto(120),
  porcoes: num(0.5, 100),
  ingredientes: z.array(itemComida).min(1).max(60),
  preparo: textoOpc(5000),
});

const planoSchema = z.object({
  nome: texto(60),
  itens: z
    .array(
      itemComida.extend({
        refeicao: z
          .string()
          .regex(/^[a-z0-9_]+$/)
          .max(30),
      }),
    )
    .max(100),
});

export const aguaSchema = z.object({ ml: inteiro(0, 20_000) });

/** Esquema do conteúdo e se o registro exige data. */
export const TIPOS: Record<TipoFitness, { schema: z.ZodType; exigeData: boolean }> = {
  perfil: { schema: perfilSchema, exigeData: false },
  medida: { schema: medidaSchema, exigeData: true },
  exercicio: { schema: exercicioSchema, exigeData: false },
  ficha: { schema: fichaSchema, exigeData: false },
  sessao: { schema: sessaoSchema, exigeData: true },
  alimento: { schema: alimentoSchema, exigeData: false },
  diario: { schema: diarioSchema, exigeData: true },
  receita: { schema: receitaSchema, exigeData: false },
  plano: { schema: planoSchema, exigeData: false },
  agua: { schema: aguaSchema, exigeData: true },
};

/** Tipos criados pela rota genérica (perfil e água têm rota própria, um por pessoa/dia). */
export const TIPOS_LIVRES = [
  "medida",
  "exercicio",
  "ficha",
  "sessao",
  "alimento",
  "diario",
  "receita",
  "plano",
] as const satisfies readonly TipoFitness[];
