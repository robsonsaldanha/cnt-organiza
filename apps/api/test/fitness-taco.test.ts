import { count } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { alimentoTaco } from "../src/db/schema.js";
import { normalizarBusca } from "../src/modulos/fitness/taco.js";
import { ambienteDeTeste, auth } from "./apoio/app.js";
import { casal } from "./apoio/financas.js";

const amb = await ambienteDeTeste();
afterAll(() => amb.banco.fechar());
beforeEach(() => amb.reiniciar());

type Alimento = { id: number; nome: string; kcal: number; proteinaG: number };

async function buscar(token: string, q: string) {
  return amb.app.inject({
    method: "GET",
    url: `/api/fitness/taco?q=${encodeURIComponent(q)}`,
    headers: auth(token),
  });
}

describe("tabela TACO", () => {
  it("a migração carrega os alimentos (dado de referência, não é apagado nos testes)", async () => {
    const [r] = await amb.banco.db.select({ n: count() }).from(alimentoTaco);
    expect(r!.n).toBe(591);
  });

  it("busca sem acento e por várias palavras", async () => {
    const c = await casal(amb);
    const r = await buscar(c.admin, "pao frances");
    expect(r.statusCode).toBe(200);
    const lista = r.json() as Alimento[];
    expect(lista[0]).toMatchObject({
      id: 53,
      nome: "Pão, trigo, francês",
      kcal: 300,
      proteinaG: 8,
    });
    const feijao = (await buscar(c.esposa.token, "Feijão carioca")).json() as Alimento[];
    expect(feijao.map((x) => x.nome)).toContain("Feijão, carioca, cozido");
    expect(feijao.every((x) => normalizarBusca(x.nome).includes("feijao"))).toBe(true);
  });

  it("consulta um alimento pelo id; inexistente → 404", async () => {
    const c = await casal(amb);
    const r = await amb.app.inject({
      method: "GET",
      url: "/api/fitness/taco/488",
      headers: auth(c.admin),
    });
    expect(r.json()).toMatchObject({
      nome: "Ovo, de galinha, inteiro, cozido/10minutos",
      kcal: 146,
    });
    const n = await amb.app.inject({
      method: "GET",
      url: "/api/fitness/taco/99999",
      headers: auth(c.admin),
    });
    expect(n.statusCode).toBe(404);
  });

  it("busca curta → 400; sem login → 401; caracteres de LIKE não quebram", async () => {
    const c = await casal(amb);
    expect((await buscar(c.admin, "a")).statusCode).toBe(400);
    expect((await buscar(c.admin, "%%_")).statusCode).toBe(400);
    expect((await buscar(c.admin, "arroz%")).statusCode).toBe(200);
    const r = await amb.app.inject({ method: "GET", url: "/api/fitness/taco?q=arroz" });
    expect(r.statusCode).toBe(401);
  });
});
