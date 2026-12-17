import { describe, expect, it } from "vitest";
import { EXERCICIOS, exercicioPorId } from "../src/fitness/exercicios.js";
import { EQUIPAMENTOS, GRUPOS, LIMITACOES } from "../src/fitness/listas.js";
import {
  gerarFicha,
  minutosEstimados,
  permitido,
  recordes,
  sugerirCarga,
  sugerirTrocas,
  volumeSessao,
  type PerfilTreino,
} from "../src/fitness/treino.js";

const base: PerfilTreino = {
  experiencia: "intermediario",
  diasSemana: 3,
  minutosTreino: 60,
  local: "academia",
  limitacoes: [],
  objetivo: "ganhar",
};

describe("biblioteca de exercícios", () => {
  it("tem por volta de 120 exercícios, ids únicos e campos válidos", () => {
    expect(EXERCICIOS.length).toBeGreaterThanOrEqual(110);
    const ids = new Set(EXERCICIOS.map((x) => x.id));
    expect(ids.size).toBe(EXERCICIOS.length);
    for (const x of EXERCICIOS) {
      expect(x.id).toMatch(/^[a-z0-9-]+$/);
      expect(GRUPOS).toContain(x.grupo);
      expect(EQUIPAMENTOS).toContain(x.equipamento);
      for (const l of x.evita) expect(LIMITACOES).toContain(l);
      expect(x.instrucoes.length).toBeGreaterThan(20);
      expect(x.dicas.length).toBeGreaterThan(10);
    }
    expect(exercicioPorId("supino-reto-barra")?.nome).toBe("Supino reto com barra");
  });
});

describe("gerador de ficha", () => {
  it("divide os dias pelo número de treinos na semana", () => {
    const nomes = (d: number) =>
      gerarFicha({ ...base, diasSemana: d }, EXERCICIOS).dias.map((x) => x.nome.split(" ")[0]);
    expect(nomes(2)).toEqual(["A", "B"]);
    expect(nomes(3)).toEqual(["A", "B", "C"]);
    expect(gerarFicha({ ...base, diasSemana: 4 }, EXERCICIOS).dias).toHaveLength(4);
    expect(gerarFicha({ ...base, diasSemana: 5 }, EXERCICIOS).dias).toHaveLength(5);
    expect(gerarFicha({ ...base, diasSemana: 6 }, EXERCICIOS).dias).toHaveLength(6);
    expect(gerarFicha({ ...base, diasSemana: 7 }, EXERCICIOS).dias).toHaveLength(6);
    expect(gerarFicha({ ...base, diasSemana: 1 }, EXERCICIOS).dias).toHaveLength(1);
  });

  it("2 dias = corpo todo; 3 = empurrar/puxar/pernas; 4 = superior/inferior", () => {
    const f2 = gerarFicha({ ...base, diasSemana: 2 }, EXERCICIOS);
    expect(f2.dias[0]!.nome).toContain("Corpo todo");
    const f3 = gerarFicha(base, EXERCICIOS);
    const grupos = (i: number) =>
      f3.dias[i]!.itens.map((x) => exercicioPorId(x.exercicioId)!.grupo);
    expect(grupos(0)).toContain("peito");
    expect(grupos(1)).toContain("costas");
    expect(grupos(2)).toContain("quadriceps");
    const f4 = gerarFicha({ ...base, diasSemana: 4 }, EXERCICIOS);
    expect(f4.dias[0]!.nome).toContain("Superior");
    expect(f4.dias[1]!.nome).toContain("Inferior");
  });

  it("volume cresce com a experiência", () => {
    const n = (experiencia: PerfilTreino["experiencia"]) =>
      gerarFicha({ ...base, experiencia, minutosTreino: 120 }, EXERCICIOS).dias[0]!.itens.length;
    expect(n("iniciante")).toBeLessThan(n("avancado"));
    const f = gerarFicha({ ...base, experiencia: "avancado", minutosTreino: 120 }, EXERCICIOS);
    expect(f.dias[0]!.itens[0]!.series).toBe(4);
  });

  it("repetições pelo objetivo: ganhar mais pesado que perder", () => {
    const g = gerarFicha(base, EXERCICIOS).dias[0]!.itens[0]!;
    const p = gerarFicha({ ...base, objetivo: "perder" }, EXERCICIOS).dias[0]!.itens[0]!;
    expect(g.repMax).toBeLessThan(p.repMax);
    expect(g.repMin).toBeLessThan(g.repMax);
  });

  it("perder gordura inclui cardio; ganhar massa não", () => {
    expect(gerarFicha({ ...base, objetivo: "perder" }, EXERCICIOS).dias[0]!.cardio).toBeTruthy();
    expect(gerarFicha(base, EXERCICIOS).dias.every((d) => !d.cardio)).toBe(true);
  });

  it("respeita o equipamento do local", () => {
    for (const local of ["peso_corpo", "casa_halteres"] as const) {
      const f = gerarFicha({ ...base, local }, EXERCICIOS);
      const permitidos =
        local === "peso_corpo"
          ? ["peso_corpo"]
          : ["halter", "peso_corpo", "elastico", "banco", "kettlebell"];
      for (const d of f.dias) {
        expect(d.itens.length).toBeGreaterThanOrEqual(3);
        for (const i of d.itens)
          expect(permitidos).toContain(exercicioPorId(i.exercicioId)!.equipamento);
      }
    }
  });

  it("evita exercícios que forçam a região com limitação", () => {
    const f = gerarFicha({ ...base, limitacoes: ["joelho", "lombar"] }, EXERCICIOS);
    for (const d of f.dias)
      for (const i of d.itens) {
        const x = exercicioPorId(i.exercicioId)!;
        expect(x.evita).not.toContain("joelho");
        expect(x.evita).not.toContain("lombar");
      }
  });

  it("cabe no tempo de treino", () => {
    const f = gerarFicha({ ...base, minutosTreino: 30, objetivo: "perder" }, EXERCICIOS);
    for (const d of f.dias) expect(minutosEstimados(d)).toBeLessThanOrEqual(33);
  });

  it("não repete exercício no mesmo dia", () => {
    for (let dias = 1; dias <= 6; dias++) {
      const f = gerarFicha(
        { ...base, diasSemana: dias, experiencia: "avancado", minutosTreino: 120 },
        EXERCICIOS,
      );
      for (const d of f.dias) {
        const ids = d.itens.map((i) => i.exercicioId);
        expect(new Set(ids).size).toBe(ids.length);
      }
    }
  });
});

describe("troca, progressão e recordes", () => {
  it("troca sugere do mesmo grupo, respeitando local e limitações", () => {
    const t = sugerirTrocas("supino-reto-barra", EXERCICIOS, {
      local: "casa_halteres",
      limitacoes: [],
    });
    expect(t.length).toBeGreaterThan(0);
    expect(t.every((x) => x.grupo === "peito" && x.id !== "supino-reto-barra")).toBe(true);
    expect(t.every((x) => permitido(x, { local: "casa_halteres", limitacoes: [] }))).toBe(true);
  });

  it("bateu o topo das repetições em todas as séries → +2,5 kg (composto) / +1 kg (isolado)", () => {
    const series = [
      { cargaKg: 40, reps: 12, feita: true },
      { cargaKg: 40, reps: 12, feita: true },
    ];
    expect(sugerirCarga({ mecanica: "composto", repMax: 12 }, series)).toEqual({
      cargaKg: 42.5,
      subir: true,
    });
    expect(sugerirCarga({ mecanica: "isolado", repMax: 12 }, series)).toEqual({
      cargaKg: 41,
      subir: true,
    });
    expect(
      sugerirCarga({ mecanica: "composto", repMax: 12 }, [
        ...series,
        { cargaKg: 40, reps: 9, feita: true },
      ]),
    ).toEqual({ cargaKg: 40, subir: false });
    expect(sugerirCarga({ mecanica: "composto", repMax: 12, cargaKg: 20 }, undefined)).toEqual({
      cargaKg: 20,
      subir: false,
    });
  });

  it("recordes pelo 1RM estimado (Epley), só séries feitas", () => {
    const r = recordes([
      {
        data: "2026-12-01",
        dados: {
          exercicios: [
            {
              exercicioId: "supino-reto-barra",
              nome: "Supino",
              series: [
                { cargaKg: 60, reps: 10, feita: true },
                { cargaKg: 100, reps: 10, feita: false },
              ],
            },
          ],
        },
      },
      {
        data: "2026-12-08",
        dados: {
          exercicios: [
            {
              exercicioId: "supino-reto-barra",
              nome: "Supino",
              series: [{ cargaKg: 70, reps: 3, feita: true }],
            },
          ],
        },
      },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      exercicioId: "supino-reto-barra",
      cargaKg: 60,
      reps: 10,
      data: "2026-12-01",
    });
    expect(r[0]!.umRM).toBe(80);
  });

  it("volume = soma de carga × repetições das séries feitas", () => {
    expect(
      volumeSessao([
        {
          series: [
            { cargaKg: 50, reps: 10, feita: true },
            { cargaKg: 50, reps: 8, feita: false },
          ],
        },
      ]),
    ).toBe(500);
  });
});
