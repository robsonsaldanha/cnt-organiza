import { describe, expect, it } from "vitest";
import {
  evolucaoCarga,
  lembretesFitness,
  resumoSemanas,
  segundaDaSemana,
  volumePorGrupo,
} from "../src/fitness/relatorios.js";

const serie = (cargaKg: number, reps: number, feita = true) => ({ cargaKg, reps, feita });

describe("relatórios", () => {
  it("semana começa na segunda", () => {
    expect(segundaDaSemana("2026-12-17")).toBe("2026-12-14"); // quinta
    expect(segundaDaSemana("2026-12-14")).toBe("2026-12-14");
    expect(segundaDaSemana("2026-12-20")).toBe("2026-12-14"); // domingo
  });

  it("resumo por semana: média só dos dias com registro, aderência ±10% da meta, treinos", () => {
    const r = resumoSemanas({
      de: "2026-12-07",
      ate: "2026-12-20",
      metaKcal: 2000,
      diario: [
        { data: "2026-12-08", kcal: 1000 },
        { data: "2026-12-08", kcal: 900 }, // dia 1900: dentro
        { data: "2026-12-09", kcal: 2500 }, // fora
        { data: "2026-12-15", kcal: 2100 }, // dentro
      ],
      sessoes: [
        { data: "2026-12-08", volumeKg: 3000, duracaoSeg: 3600 },
        { data: "2026-12-10", volumeKg: 2000, duracaoSeg: 1800 },
      ],
      pesos: [
        { data: "2026-12-07", valor: 80 },
        { data: "2026-12-13", valor: 79.4 },
        { data: "2026-12-16", valor: 79 },
      ],
    });
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({
      semana: "2026-12-07",
      diasComRegistro: 2,
      kcalMedia: 2200,
      aderenciaPct: 50,
      treinos: 2,
      volumeKg: 5000,
      minutosTreino: 90,
      pesoFim: 79.4,
    });
    expect(r[1]).toMatchObject({
      semana: "2026-12-14",
      diasComRegistro: 1,
      kcalMedia: 2100,
      aderenciaPct: 100,
      treinos: 0,
      pesoFim: 79,
    });
  });

  it("semana sem registro fica com média nula", () => {
    const [s] = resumoSemanas({
      de: "2026-12-14",
      ate: "2026-12-20",
      metaKcal: 2000,
      diario: [],
      sessoes: [],
      pesos: [],
    });
    expect(s?.kcalMedia).toBeNull();
    expect(s?.aderenciaPct).toBeNull();
    expect(s?.pesoFim).toBeNull();
  });

  it("volume por grupo conta só séries feitas", () => {
    const v = volumePorGrupo([
      {
        exercicios: [
          { grupo: "peito", series: [serie(60, 10), serie(60, 8), serie(60, 0, false)] },
          { grupo: "costas", series: [serie(50, 10)] },
          { grupo: null, series: [serie(10, 10)] },
        ],
      },
      { exercicios: [{ grupo: "peito", series: [serie(20, 12)] }] },
    ]);
    expect(v).toEqual([
      { grupo: "peito", series: 3, volumeKg: 1320 },
      { grupo: "costas", series: 1, volumeKg: 500 },
      { grupo: "outros", series: 1, volumeKg: 100 },
    ]);
  });

  it("evolução de carga: melhor série de cada dia do exercício (1RM estimado e carga máxima)", () => {
    const e = evolucaoCarga(
      [
        {
          data: "2026-12-10",
          exercicios: [{ exercicioId: "supino", series: [serie(60, 10), serie(70, 3)] }],
        },
        { data: "2026-12-03", exercicios: [{ exercicioId: "supino", series: [serie(55, 10)] }] },
        { data: "2026-12-05", exercicios: [{ exercicioId: "remada", series: [serie(40, 10)] }] },
      ],
      "supino",
    );
    expect(e).toEqual([
      { data: "2026-12-03", umRM: 73.3, cargaMaxKg: 55 },
      { data: "2026-12-10", umRM: 80, cargaMaxKg: 70 },
    ]);
  });

  it("lembretes: treino nos dias marcados, água no intervalo, pesagem semanal, refeições", () => {
    const agora = new Date(2026, 11, 17, 7, 30); // quinta, 07:30 local
    const l = lembretesFitness(
      {
        treino: { ativo: true, hora: "18:00", dias: [1, 4] }, // seg e qui
        agua: { ativo: true, de: "08:00", ate: "10:00", intervaloMin: 60 },
        pesagem: { ativo: true, diaSemana: 1, hora: "07:00" },
        refeicoes: { ativo: true, horarios: ["12:00"] },
      },
      agora,
      7,
    );
    const de = (prefixo: string) => l.filter((x) => x.id.startsWith(prefixo));
    expect(de("treino").map((x) => x.quando.getDate())).toEqual([17, 21]);
    expect(de("treino")[0]?.quando.getHours()).toBe(18);
    expect(
      de("agua")
        .filter((x) => x.quando.getDate() === 17)
        .map((x) => x.quando.getHours()),
    ).toEqual([8, 9, 10]);
    expect(de("pesagem").map((x) => x.quando.getDate())).toEqual([21]);
    expect(de("refeicao")).toHaveLength(7);
    expect(l.every((x) => x.quando.getTime() > agora.getTime())).toBe(true);
    expect(new Set(l.map((x) => x.id)).size).toBe(l.length);
  });

  it("lembretes desligados não geram nada", () => {
    expect(
      lembretesFitness(
        { treino: { ativo: false, hora: "18:00", dias: [1] } },
        new Date(2026, 11, 17),
        7,
      ),
    ).toEqual([]);
    expect(lembretesFitness(null, new Date(2026, 11, 17), 7)).toEqual([]);
  });
});
