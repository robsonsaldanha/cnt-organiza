import { describe, expect, it } from "vitest";
import type { Leitura } from "@organiza/shared/src/leitores";
import { tratarFila } from "../src/lib/fila";

const n = (id: string, texto: string) => ({ id, pacote: "p", titulo: "t", texto, quando: 0 });
const leitura = { banco: "nubank", valorCentavos: 100 } as Leitura;
const ler = (x: { texto: string }) =>
  x.texto === "lixo" ? null : x.texto === "generica" ? { ...leitura, generica: true } : leitura;

describe("fila de notificações", () => {
  it("só tira da fila o que foi enviado ou não é de banco; falha de rede fica", async () => {
    const fila = [n("a", "ok"), n("b", "lixo"), n("c", "sem-rede"), n("d", "generica")];
    const r = await tratarFila(fila, ler, async (x) => {
      if (x.texto === "sem-rede") throw new Error("offline");
    });
    expect(r.enviadas).toBe(2);
    expect(r.tratados).toEqual(["a", "b", "d"]);
    expect(r.desconhecidas.map((x) => x.id)).toEqual(["b", "d"]);
  });
});
