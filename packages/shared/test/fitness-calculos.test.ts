import { describe, expect, it } from "vitest";
import {
  agua,
  calcularMetas,
  epley,
  faixaImc,
  gastoTotal,
  gorduraMarinha,
  idade,
  imc,
  kcalPorMet,
  macros,
  mediaMovel,
  metaCalorias,
  PISO_KCAL,
  tmb,
  type PerfilCalculo,
} from "../src/fitness/calculos.js";

const homem: PerfilCalculo = {
  sexo: "masculino",
  nascimento: "1990-06-15",
  alturaCm: 180,
  pesoKg: 90,
  atividade: "moderado",
  objetivo: "perder",
  ritmo: "moderado",
};
const mulher: PerfilCalculo = {
  sexo: "feminino",
  nascimento: "1992-01-20",
  alturaCm: 160,
  pesoKg: 50,
  atividade: "sedentario",
  objetivo: "perder",
  ritmo: "rapido",
};
const HOJE = "2026-12-17";

describe("idade", () => {
  it("conta aniversário ainda não feito no ano", () => {
    expect(idade("1990-06-15", HOJE)).toBe(36);
    expect(idade("1990-12-18", HOJE)).toBe(35);
    expect(idade("1990-12-17", HOJE)).toBe(36);
  });
});

describe("IMC", () => {
  it("peso / altura² com faixas da OMS", () => {
    expect(imc(90, 180)).toBeCloseTo(27.78, 2);
    expect(faixaImc(18.4)).toBe("abaixo");
    expect(faixaImc(22)).toBe("normal");
    expect(faixaImc(27.8)).toBe("sobrepeso");
    expect(faixaImc(31)).toBe("obesidade");
  });
});

describe("gasto basal (Mifflin-St Jeor) e total", () => {
  it("homem: 10p + 6,25a − 5i + 5", () => {
    expect(tmb({ sexo: "masculino", pesoKg: 90, alturaCm: 180, idade: 36 })).toBe(1850);
  });
  it("mulher: 10p + 6,25a − 5i − 161", () => {
    expect(tmb({ sexo: "feminino", pesoKg: 60, alturaCm: 160, idade: 34 })).toBe(1269);
  });
  it("total = basal × fator de atividade", () => {
    expect(gastoTotal(1850, "moderado")).toBeCloseTo(2867.5, 1);
    expect(gastoTotal(1269, "sedentario")).toBeCloseTo(1522.8, 1);
  });
});

describe("meta de calorias", () => {
  it("déficit pelo ritmo, arredondado de 10 em 10", () => {
    const m = metaCalorias({
      gasto: 2883,
      sexo: "masculino",
      objetivo: "perder",
      ritmo: "moderado",
    });
    expect(m.kcal).toBe(2450); // −15%
    expect(m.limitadoPeloPiso).toBe(false);
  });
  it("nunca abaixo do piso de 1.200 (mulher) e 1.500 (homem)", () => {
    expect(PISO_KCAL).toEqual({ feminino: 1200, masculino: 1500 });
    const m = metaCalorias({ gasto: 1400, sexo: "feminino", objetivo: "perder", ritmo: "rapido" });
    expect(m.kcal).toBe(1200);
    expect(m.limitadoPeloPiso).toBe(true);
    const h = metaCalorias({ gasto: 1700, sexo: "masculino", objetivo: "perder", ritmo: "rapido" });
    expect(h.kcal).toBe(1500);
  });
  it("déficit nunca passa de 25%", () => {
    const m = metaCalorias({ gasto: 4000, sexo: "masculino", objetivo: "perder", ritmo: "rapido" });
    expect(m.kcal).toBeGreaterThanOrEqual(3000);
  });
  it("ganhar soma superávit; manter fica no gasto; recompor tira 5%", () => {
    expect(
      metaCalorias({ gasto: 2500, sexo: "masculino", objetivo: "ganhar", ritmo: "moderado" }).kcal,
    ).toBe(2750);
    expect(
      metaCalorias({ gasto: 2500, sexo: "masculino", objetivo: "manter", ritmo: "rapido" }).kcal,
    ).toBe(2500);
    expect(
      metaCalorias({ gasto: 2500, sexo: "masculino", objetivo: "recompor", ritmo: "lento" }).kcal,
    ).toBe(2380);
  });
});

describe("macros e água", () => {
  it("proteína e gordura por kg, o resto em carboidrato", () => {
    const m = macros({ kcal: 2450, pesoKg: 90, alturaCm: 180, objetivo: "perder" });
    expect(m.proteinaG).toBe(180); // 2,0 g/kg
    expect(m.gorduraG).toBe(72); // 0,8 g/kg
    expect(m.carboidratoG).toBe(Math.round((2450 - 180 * 4 - 72 * 9) / 4));
  });
  it("na obesidade usa o peso de referência (IMC 25) para não exagerar a proteína", () => {
    const m = macros({ kcal: 2400, pesoKg: 130, alturaCm: 170, objetivo: "perder" });
    expect(m.proteinaG).toBeGreaterThanOrEqual(144);
    expect(m.proteinaG).toBeLessThanOrEqual(145);
  });
  it("carboidrato nunca negativo", () => {
    const m = macros({ kcal: 1200, pesoKg: 110, alturaCm: 200, objetivo: "recompor" });
    expect(m.carboidratoG).toBeGreaterThanOrEqual(0);
  });
  it("água: 35 ml/kg, de 50 em 50", () => {
    expect(agua(60)).toBe(2100);
    expect(agua(73)).toBe(2550);
  });
});

describe("metas completas", () => {
  it("junta tudo a partir do perfil", () => {
    const m = calcularMetas(homem, HOJE);
    expect(m.idade).toBe(36);
    expect(m.tmb).toBe(1850);
    expect(m.kcal).toBe(2440);
    expect(m.aguaMl).toBe(3150);
    expect(m.alertas).toEqual([]);
  });
  it("mulher sedentária com ritmo rápido fica no piso e recebe alerta", () => {
    const m = calcularMetas(mulher, HOJE);
    expect(m.kcal).toBe(1200);
    expect(m.alertas).toContain("piso");
  });
  it("menor de 18 anos: nenhum déficit sugerido e alerta", () => {
    const m = calcularMetas({ ...homem, nascimento: "2010-01-01" }, HOJE);
    expect(m.kcal).toBe(Math.round(m.gasto / 10) * 10);
    expect(m.alertas).toContain("menor");
  });
  it("IMC abaixo do normal não sugere perder peso", () => {
    const m = calcularMetas({ ...mulher, pesoKg: 44 }, HOJE);
    expect(m.alertas).toContain("abaixo_do_peso");
    expect(m.kcal).toBeGreaterThanOrEqual(Math.round(m.gasto / 10) * 10);
  });
  it("metas manuais substituem as calculadas, mas o piso vale", () => {
    const m = calcularMetas({ ...homem, manual: { kcal: 1000, proteinaG: 200 } }, HOJE);
    expect(m.kcal).toBe(1500);
    expect(m.proteinaG).toBe(200);
  });
});

describe("outros cálculos", () => {
  it("% de gordura pelo método da Marinha", () => {
    expect(
      gorduraMarinha({ sexo: "masculino", alturaCm: 180, cinturaCm: 90, pescocoCm: 40 }),
    ).toBeCloseTo(18.6, 0);
    expect(
      gorduraMarinha({
        sexo: "feminino",
        alturaCm: 165,
        cinturaCm: 75,
        quadrilCm: 100,
        pescocoCm: 33,
      }),
    ).toBeCloseTo(29.4, 0);
    expect(gorduraMarinha({ sexo: "feminino", alturaCm: 165, cinturaCm: 75, pescocoCm: 33 })).toBe(
      null,
    );
  });
  it("1RM estimado (Epley)", () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(100, 10)).toBeCloseTo(133.3, 1);
    expect(epley(100, 0)).toBe(0);
  });
  it("calorias por MET", () => {
    expect(kcalPorMet(8, 70, 30)).toBeCloseTo(294, 0);
  });
  it("média móvel de 7 dias por data", () => {
    const pts = [
      { data: "2026-12-01", valor: 80 },
      { data: "2026-12-03", valor: 79 },
      { data: "2026-12-09", valor: 78 },
    ];
    const m = mediaMovel(pts, 7);
    expect(m[0]!.media).toBe(80);
    expect(m[1]!.media).toBe(79.5);
    expect(m[2]!.media).toBe(78.5); // 03 e 09 (01 está fora dos 7 dias)
  });
});
