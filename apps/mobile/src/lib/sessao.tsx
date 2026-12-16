import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, definirAoPerderSessao, guardarSessao, limparSessao, renovar } from "./api";
import { limparLembretes } from "./lembretes";
import { limparNotificacoesLocais } from "./notificacoes";
import { lerRefresh } from "./armazenamento";

export type Papel = "admin_familia" | "adulto" | "dependente";
export type FamiliaDoUsuario = { id: string; nome: string; papel: Papel; membroId?: string };
export type Eu = {
  id: string;
  nome: string;
  email: string;
  eDev: boolean;
  trocaSenha: boolean;
  familias: FamiliaDoUsuario[];
};

type Estado = { carregando: boolean; eu: Eu | null };

type Sessao = Estado & {
  familia: FamiliaDoUsuario | null;
  ehAdmin: boolean;
  entrar: (email: string, senha: string) => Promise<void>;
  sair: () => Promise<void>;
  trocarSenha: (senhaAtual: string, senhaNova: string) => Promise<void>;
  recarregar: () => Promise<void>;
};

const Contexto = createContext<Sessao | null>(null);

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ carregando: true, eu: null });

  const carregarEu = useCallback(async () => {
    const eu = await api<Eu>("/api/eu");
    setEstado({ carregando: false, eu });
  }, []);

  useEffect(() => {
    definirAoPerderSessao(() => setEstado({ carregando: false, eu: null }));
    (async () => {
      try {
        if ((await lerRefresh()) && (await renovar())) await carregarEu();
        else setEstado({ carregando: false, eu: null });
      } catch {
        setEstado({ carregando: false, eu: null });
      }
    })();
  }, [carregarEu]);

  const entrar = useCallback(
    async (email: string, senha: string) => {
      const s = await api<{ acesso: string; refresh: string }>("/api/auth/login", {
        corpo: { email, senha },
        semSessao: true,
      });
      await guardarSessao(s);
      await carregarEu();
    },
    [carregarEu],
  );

  const sair = useCallback(async () => {
    const refresh = await lerRefresh();
    if (refresh)
      await api("/api/auth/sair", { corpo: { refresh }, semSessao: true }).catch(() => undefined);
    await limparSessao();
    limparNotificacoesLocais();
    void limparLembretes().catch(() => undefined);
    setEstado({ carregando: false, eu: null });
  }, []);

  const trocarSenha = useCallback(
    async (senhaAtual: string, senhaNova: string) => {
      const s = await api<{ acesso: string; refresh: string }>("/api/auth/trocar-senha", {
        corpo: { senhaAtual, senhaNova },
      });
      await guardarSessao(s);
      await carregarEu();
    },
    [carregarEu],
  );

  const valor = useMemo<Sessao>(() => {
    const familia = estado.eu?.familias[0] ?? null;
    return {
      ...estado,
      familia,
      ehAdmin: familia?.papel === "admin_familia",
      entrar,
      sair,
      trocarSenha,
      recarregar: carregarEu,
    };
  }, [estado, entrar, sair, trocarSenha, carregarEu]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSessao(): Sessao {
  const s = useContext(Contexto);
  if (!s) throw new Error("useSessao fora do ProvedorSessao");
  return s;
}
