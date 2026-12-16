import { describe, expect, it } from "vitest";
import type { Conta } from "../src/lib/financas";
import { cartaoDaConta, contasParaPagar, lerEscolha } from "../src/lib/cartaoNaConta";

const c = (id: string, tipo: Conta["tipo"], contaVinculadaId: string | null = null) =>
  ({ id, nome: id, tipo, contaVinculadaId }) as unknown as Conta;
const contas = [
  c("inter", "corrente"),
  c("inter-cred", "cartao_credito", "inter"),
  c("loja", "cartao_credito"),
  c("carteira", "carteira"),
];

describe("cartão dentro da conta", () => {
  it("acha o cartão da conta", () => {
    expect(cartaoDaConta(contas, "inter")?.id).toBe("inter-cred");
    expect(cartaoDaConta(contas, "carteira")).toBeUndefined();
    expect(cartaoDaConta(contas, null)).toBeUndefined();
  });
  it("lista de 'Pago com' esconde o cartão que já está dentro de uma conta", () => {
    expect(contasParaPagar(contas).map((x) => x.id)).toEqual(["inter", "loja", "carteira"]);
  });
  it("lê a escolha: cartão vinculado vira conta + crédito", () => {
    expect(lerEscolha(contas, "inter-cred")).toEqual({ base: "inter", credito: true });
    expect(lerEscolha(contas, "inter")).toEqual({ base: "inter", credito: false });
    expect(lerEscolha(contas, "loja")).toEqual({ base: "loja", credito: false });
    expect(lerEscolha(contas, null)).toEqual({ base: null, credito: false });
  });
  it("cartão cuja conta sumiu da lista volta a ser avulso", () => {
    const so = [c("x-cred", "cartao_credito", "x")];
    expect(contasParaPagar(so).map((x) => x.id)).toEqual(["x-cred"]);
    expect(lerEscolha(so, "x-cred")).toEqual({ base: "x-cred", credito: false });
  });
});
