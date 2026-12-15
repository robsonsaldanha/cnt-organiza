import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { api } from "./api";
import { useSessao } from "./sessao";

type Ouvinte = () => void;
const ouvintes = new Set<Ouvinte>();

/** Pede para a contagem de "A confirmar" ser recarregada (após confirmar/descartar). */
export function atualizarContagem() {
  ouvintes.forEach((o) => o());
}

/** Quantidade de sugestões pendentes, para o selo da aba. Atualiza ao voltar ao app e a cada minuto. */
export function useContagemConfirmar(): number {
  const { familia } = useSessao();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!familia) return;
    let vivo = true;
    const buscar = () =>
      api<{ pendentes: number }>(`/api/familias/${familia.id}/sugestoes/contagem`)
        .then((r) => vivo && setN(r.pendentes))
        .catch(() => undefined);
    buscar();
    ouvintes.add(buscar);
    const t = setInterval(buscar, 60_000);
    const s = AppState.addEventListener("change", (e) => e === "active" && buscar());
    return () => {
      vivo = false;
      ouvintes.delete(buscar);
      clearInterval(t);
      s.remove();
    };
  }, [familia]);
  return n;
}
