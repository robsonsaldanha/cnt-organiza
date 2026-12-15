import { Platform } from "react-native";
import { gravarRefresh, lerRefresh } from "./armazenamento";

/** Web usa o mesmo domínio (/api via nginx). Android usa o domínio de produção. */
export const BASE_API =
  Platform.OS === "web"
    ? ""
    : (process.env.EXPO_PUBLIC_API_URL ?? "https://organiza.cntoficial.com.br");

export class ErroApi extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

let acesso: string | null = null;
let renovando: Promise<boolean> | null = null;
let aoPerderSessao: (() => void) | null = null;

export function definirAoPerderSessao(fn: () => void) {
  aoPerderSessao = fn;
}

export async function guardarSessao(s: { acesso: string; refresh: string }) {
  acesso = s.acesso;
  await gravarRefresh(s.refresh);
}

export async function limparSessao() {
  acesso = null;
  await gravarRefresh(null);
}

/** Troca o refresh por um par novo. Uma renovação por vez (várias telas podem pedir juntas). */
export function renovar(): Promise<boolean> {
  renovando ??= (async () => {
    try {
      const refresh = await lerRefresh();
      if (!refresh) return false;
      const r = await fetch(`${BASE_API}/api/auth/renovar`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!r.ok) {
        if (r.status === 401) await limparSessao();
        return false;
      }
      await guardarSessao(await r.json());
      return true;
    } catch {
      return false;
    } finally {
      renovando = null;
    }
  })();
  return renovando;
}

async function lerErro(r: Response): Promise<ErroApi> {
  try {
    const j = (await r.json()) as { erro?: { codigo?: string; mensagem?: string } };
    return new ErroApi(r.status, j.erro?.codigo ?? "erro", j.erro?.mensagem ?? "Algo deu errado.");
  } catch {
    return new ErroApi(r.status, "erro", "Algo deu errado. Tente de novo.");
  }
}

/** Chamada autenticada. Em 401 renova uma vez e repete; se não der, encerra a sessão. */
export async function api<T>(
  caminho: string,
  opcoes: { metodo?: string; corpo?: unknown; semSessao?: boolean } = {},
): Promise<T> {
  const fazer = () =>
    fetch(`${BASE_API}${caminho}`, {
      method: opcoes.metodo ?? (opcoes.corpo !== undefined ? "POST" : "GET"),
      headers: {
        ...(opcoes.corpo !== undefined ? { "content-type": "application/json" } : {}),
        ...(acesso && !opcoes.semSessao ? { authorization: `Bearer ${acesso}` } : {}),
      },
      body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
    });
  let r: Response;
  try {
    r = await fazer();
    if (r.status === 401 && !opcoes.semSessao) {
      if (await renovar()) r = await fazer();
      else {
        aoPerderSessao?.();
        throw new ErroApi(401, "nao_autenticado", "Sua sessão expirou. Entre de novo.");
      }
    }
  } catch (e) {
    if (e instanceof ErroApi) throw e;
    throw new ErroApi(0, "sem_conexao", "Sem conexão com o servidor. Verifique a internet.");
  }
  if (!r.ok) throw await lerErro(r);
  if (r.status === 204) return undefined as T;
  return (await r.json()) as T;
}
