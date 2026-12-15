import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ErroApi } from "./api";

/** Carrega dados ao abrir/voltar para a tela; expõe recarregar (puxar para atualizar). */
export function useDados<T>(buscar: () => Promise<T>, deps: unknown[]) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [recarregando, setRecarregando] = useState(false);
  const atual = useRef(0);

  // deps controla quando a busca muda (como em useCallback).
  const executar = useCallback(buscar, deps);

  const carregar = useCallback(
    async (puxou = false) => {
      const id = ++atual.current;
      if (puxou) setRecarregando(true);
      try {
        const r = await executar();
        if (id === atual.current) {
          setDados(r);
          setErro(null);
        }
      } catch (e) {
        if (id === atual.current)
          setErro(e instanceof ErroApi ? e.message : "Não foi possível carregar.");
      } finally {
        if (id === atual.current) {
          setCarregando(false);
          setRecarregando(false);
        }
      }
    },
    [executar],
  );

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar]),
  );

  return { dados, erro, carregando, recarregando, recarregar: () => carregar(true), setDados };
}
