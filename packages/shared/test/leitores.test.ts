import { describe, expect, it } from "vitest";
import { bancoDoPacote, extrairValor, lerNotificacao } from "../src/leitores.js";

const nu = (titulo: string, texto: string) =>
  lerNotificacao({ pacote: "com.nu.production", titulo, texto });

describe("extrairValor", () => {
  it("lê formatos brasileiros", () => {
    expect(extrairValor("R$ 47,90")).toBe(4790);
    expect(extrairValor("R$1.234,56 aprovada")).toBe(123456);
    expect(extrairValor("de R$ 10 em")).toBe(1000);
    expect(extrairValor("sem valor")).toBeNull();
    expect(extrairValor("R$ 0,00")).toBeNull();
  });
});

describe("bancoDoPacote", () => {
  it("reconhece os 5 bancos e ignora outros apps", () => {
    expect(bancoDoPacote("com.nu.production")).toBe("nubank");
    expect(bancoDoPacote("com.itau")).toBe("itau");
    expect(bancoDoPacote("com.mercadopago.wallet")).toBe("mercado_pago");
    expect(bancoDoPacote("com.c6bank.app")).toBe("c6");
    expect(bancoDoPacote("br.gov.caixa.tem")).toBe("caixa");
    expect(bancoDoPacote("com.whatsapp")).toBeNull();
  });
});

describe("lerNotificacao", () => {
  it("Nubank: compra no crédito", () => {
    const r = nu(
      "Compra aprovada",
      "Compra de R$ 47,90 APROVADA em IFOOD *IFOOD para o cartão com final 1234.",
    );
    expect(r).toMatchObject({
      banco: "nubank",
      tipo: "despesa",
      valorCentavos: 4790,
      estabelecimento: "IFOOD *IFOOD",
      metodo: "credito",
      finalCartao: "1234",
      generica: false,
    });
  });
  it("Nubank: Pix recebido", () => {
    const r = nu(
      "Transferência recebida",
      "Você recebeu uma transferência de R$ 150,00 de MARIA SILVA.",
    );
    expect(r).toMatchObject({
      tipo: "receita",
      valorCentavos: 15000,
      estabelecimento: "MARIA SILVA",
    });
  });
  it("Nubank: Pix enviado", () => {
    const r = nu("Pix enviado", "Você enviou R$ 50,00 para JOAO SOUZA.");
    expect(r).toMatchObject({
      tipo: "despesa",
      valorCentavos: 5000,
      metodo: "pix",
      estabelecimento: "JOAO SOUZA",
    });
  });
  it("Itaú: compra no cartão", () => {
    const r = lerNotificacao({
      pacote: "com.itau",
      titulo: "Itaú",
      texto: "Compra aprovada no cartão final 9876 de R$ 120,35 em POSTO SHELL em 15/12 às 12:30.",
    });
    expect(r).toMatchObject({
      banco: "itau",
      tipo: "despesa",
      valorCentavos: 12035,
      estabelecimento: "POSTO SHELL",
      finalCartao: "9876",
    });
  });
  it("Itaú: Pix recebido", () => {
    const r = lerNotificacao({
      pacote: "com.itau",
      titulo: "Pix recebido",
      texto: "Pix recebido de EMPRESA LTDA no valor de R$ 3.500,00.",
    });
    expect(r).toMatchObject({
      tipo: "receita",
      valorCentavos: 350000,
      estabelecimento: "EMPRESA LTDA",
      metodo: "pix",
    });
  });
  it("Mercado Pago: pagamento", () => {
    const r = lerNotificacao({
      pacote: "com.mercadopago.wallet",
      titulo: "Pagamento aprovado",
      texto: "Você pagou R$ 89,90 a Loja Exemplo.",
    });
    expect(r).toMatchObject({
      banco: "mercado_pago",
      tipo: "despesa",
      valorCentavos: 8990,
      estabelecimento: "Loja Exemplo",
    });
  });
  it("Mercado Pago: dinheiro recebido", () => {
    const r = lerNotificacao({
      pacote: "com.mercadopago.wallet",
      titulo: "Você recebeu dinheiro",
      texto: "Você recebeu R$ 25,00 de Ana.",
    });
    expect(r).toMatchObject({ tipo: "receita", valorCentavos: 2500, estabelecimento: "Ana" });
  });
  it("C6: compra", () => {
    const r = lerNotificacao({
      pacote: "com.c6bank.app",
      titulo: "Compra aprovada",
      texto: "Compra de R$ 32,00 aprovada em PADARIA BOM PAO no cartão final 4321.",
    });
    expect(r).toMatchObject({
      banco: "c6",
      tipo: "despesa",
      valorCentavos: 3200,
      estabelecimento: "PADARIA BOM PAO",
      finalCartao: "4321",
    });
  });
  it("Caixa: compra no débito", () => {
    const r = lerNotificacao({
      pacote: "br.com.gabba.Caixa",
      titulo: "CAIXA",
      texto: "Compra no débito aprovada R$ 15,50 SUPERMERCADO ABC 15/12 10:02",
    });
    expect(r).toMatchObject({
      banco: "caixa",
      tipo: "despesa",
      valorCentavos: 1550,
      metodo: "debito",
      estabelecimento: "SUPERMERCADO ABC",
    });
  });
  it("ignora o que não é movimentação", () => {
    expect(nu("Fatura fechada", "Sua fatura fechou em R$ 1.200,00.")).toBeNull();
    expect(nu("Compra recusada", "Compra de R$ 10,00 recusada em LOJA.")).toBeNull();
    expect(nu("Oferta", "Empréstimo pré-aprovado de R$ 5.000,00")).toBeNull();
    expect(nu("Bom dia", "Confira as novidades do app")).toBeNull();
  });
  it("fallback genérico: só o valor", () => {
    const r = lerNotificacao({
      pacote: "com.c6bank.app",
      titulo: "C6",
      texto: "Movimentação de R$ 70,00 na sua conta",
    });
    expect(r).toMatchObject({ valorCentavos: 7000, tipo: null, generica: true });
  });
});
