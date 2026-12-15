import { auth, type ambienteDeTeste } from "./app.js";
import { cadastrarAdulto, cenarioFamilia } from "./familia.js";

type Amb = Awaited<ReturnType<typeof ambienteDeTeste>>;
type Metodo = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

/** Atalho para chamar rotas de uma família com o token de alguém. */
export function api(amb: Amb, token: string, fid: string) {
  const chamar = (method: Metodo, caminho: string, payload?: unknown) =>
    amb.app.inject({
      method,
      url: `/api/familias/${fid}${caminho}`,
      headers: auth(token),
      ...(payload !== undefined && { payload: payload as object }),
    });
  return {
    get: (c: string) => chamar("GET", c),
    post: (c: string, p: unknown = {}) => chamar("POST", c, p),
    patch: (c: string, p: unknown) => chamar("PATCH", c, p),
    put: (c: string, p: unknown) => chamar("PUT", c, p),
    del: (c: string) => chamar("DELETE", c),
  };
}

/** Família com admin (Robson) e adulta (Esposa), clientes prontos e ids de membro. */
export async function casal(amb: Amb, sufixo = "a") {
  const c = await cenarioFamilia(amb, sufixo);
  const esposa = await cadastrarAdulto(
    amb,
    c.familiaId,
    c.admin,
    `esposa-${sufixo}@exemplo.test`,
    "Esposa",
  );
  const eu = await amb.app.inject({ method: "GET", url: "/api/eu", headers: auth(c.admin) });
  const adminMembroId = eu.json().familias[0].membroId as string;
  return {
    ...c,
    adminMembroId,
    esposa,
    adminApi: api(amb, c.admin, c.familiaId),
    esposaApi: api(amb, esposa.token, c.familiaId),
    devApi: api(amb, c.dev, c.familiaId),
  };
}
