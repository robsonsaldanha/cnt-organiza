import { describe, expect, it } from "vitest";
import type { ContaPagar, Lancamento } from "../src/lib/financas";
import { juntarPorDia } from "../src/lib/previstos";

const l = (id: string, data: string, escopo = "familia") =>
  ({ id, data, escopo, tipo: "despesa" }) as unknown as Lancamento;
const v = (id: string, vencimento: string, status = "pendente", escopo = "familia") =>
  ({ id, vencimento, status, escopo }) as unknown as ContaPagar;

describe("previstos em Lançamentos", () => {
  it("junta por dia, mais recente primeiro, lançamento antes do previsto", () => {
    const r = juntarPorDia(
      [l("a", "2027-01-10")],
      [v("p", "2027-01-10"), v("q", "2027-01-20")],
      "todos",
    );
    expect(r.map(([d, i]) => [d, i.map((x) => x.tipo)])).toEqual([
      ["2027-01-20", ["previsto"]],
      ["2027-01-10", ["lancamento", "previsto"]],
    ]);
  });
  it("vencimento pago ou descartado não aparece; filtro de escopo vale para os dois", () => {
    const r = juntarPorDia(
      [l("a", "2027-01-10", "individual")],
      [
        v("p", "2027-01-11", "paga"),
        v("q", "2027-01-12", "pendente", "individual"),
        v("r", "2027-01-13"),
      ],
      "individual",
    );
    expect(r.flatMap(([, i]) => i.map((x) => (x.tipo === "lancamento" ? x.l.id : x.v.id)))).toEqual(
      ["q", "a"],
    );
  });
});
