import { useEffect } from "react";
import { AppState } from "react-native";
import { leitorNativo } from "../../modules/leitor-notificacoes/src";
import { atualizarContagem } from "./contagem";
import { processarPendentes, reenviarFalhas } from "./notificacoes";
import { useSessao } from "./sessao";

/** Na área logada do Android: processa a fila ao abrir/voltar ao app e a cada notificação nova. */
export function useLeitorNotificacoes() {
  const { familia } = useSessao();
  useEffect(() => {
    if (!leitorNativo || !familia) return;
    const fid = familia.id;
    const rodar = async () => {
      await reenviarFalhas(fid);
      if ((await processarPendentes(fid)) > 0) atualizarContagem();
    };
    void rodar();
    const app = AppState.addEventListener("change", (e) => e === "active" && void rodar());
    const ev = leitorNativo.addListener("notificacao", () => void rodar());
    return () => {
      app.remove();
      ev.remove();
    };
  }, [familia]);
}
