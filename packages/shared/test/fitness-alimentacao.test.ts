import { describe, expect, it } from "vitest";
import {
  MEDIDAS_TACO,
  nutrientesPara,
  percentuais,
  resumoReceita,
  somar,
} from "../src/fitness/alimentacao.js";

const paoFrances = {
  kcal: 300,
  proteinaG: 8,
  carboidratoG: 58.6,
  gorduraG: 3.1,
  fibraG: 2.3,
  sodioMg: 648,
};
const ovo = {
  kcal: 146,
  proteinaG: 13.3,
  carboidratoG: 0.6,
  gorduraG: 9.5,
  fibraG: null,
  sodioMg: 146,
};

describe("alimentação", () => {
  it("nutrientes proporcionais aos gramas (valores da TACO são por 100 g)", () => {
    expect(nutrientesPara(paoFrances, 50)).toEqual({
      kcal: 150,
      proteinaG: 4,
      carboidratoG: 29.3,
      gorduraG: 1.6,
      fibraG: 1.2,
      sodioMg: 324,
    });
    expect(nutrientesPara(ovo, 100).fibraG).toBeNull();
  });

  it("soma conta nulos como zero", () => {
    const t = somar([nutrientesPara(paoFrances, 50), nutrientesPara(ovo, 50)]);
    expect(t.kcal).toBe(150 + 73);
    expect(t.proteinaG).toBe(10.7);
    expect(t.fibraG).toBe(1.2);
  });

  it("medidas caseiras de alimentos comuns", () => {
    expect(MEDIDAS_TACO[53]).toEqual([{ nome: "unidade", gramas: 50 }]);
    for (const lista of Object.values(MEDIDAS_TACO))
      for (const m of lista) expect(m.gramas).toBeGreaterThan(0);
  });

  it("receita: total, por porção e por 100 g", () => {
    const r = resumoReceita({
      porcoes: 2,
      ingredientes: [
        { ...nutrientesPara(paoFrances, 100), gramas: 100 },
        { ...nutrientesPara(ovo, 100), gramas: 100 },
      ],
    });
    expect(r.total.kcal).toBe(446);
    expect(r.porcao.kcal).toBe(223);
    expect(r.gramasPorcao).toBe(100);
    expect(r.por100.kcal).toBe(223);
  });

  it("percentual de calorias por macro", () => {
    expect(percentuais({ kcal: 0, proteinaG: 25, carboidratoG: 50, gorduraG: 0 })).toEqual({
      proteina: 33,
      carboidrato: 67,
      gordura: 0,
    });
  });
});
