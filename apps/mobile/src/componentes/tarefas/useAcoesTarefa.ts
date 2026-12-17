import { ErroApi } from "../../lib/api";
import { avisar, vibrar } from "../../lib/dialogo";
import { tarefas, type Tarefa } from "../../lib/tarefas";
import { reagendarLembretesTarefas } from "../../lib/useTarefasBase";
import { useSessao } from "../../lib/sessao";
import { useDesfazer } from "./Desfazer";

/** Concluir/reabrir com "Desfazer", e lembretes reagendados depois de qualquer mudança. */
export function useAcoesTarefa(aoMudar: () => void) {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const desfazer = useDesfazer();

  function mudou() {
    aoMudar();
    void reagendarLembretesTarefas(fid, familia?.membroId);
  }

  async function alternar(t: Pick<Tarefa, "id" | "status" | "titulo" | "repeticao">) {
    try {
      if (t.status === "aberta") {
        const r = await tarefas.concluir(fid, t.id);
        vibrar("sucesso");
        desfazer.mostrar({
          texto: r.proxima
            ? `Feita. Próxima: ${r.proxima.prazo?.split("-").reverse().join("/")}`
            : "Concluída",
          desfazer: async () => {
            await tarefas.reabrir(fid, t.id).catch(() => undefined);
            mudou();
          },
        });
      } else {
        await tarefas.reabrir(fid, t.id);
      }
      mudou();
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : "Tente de novo.");
      mudou();
    }
  }

  return { alternar, mudou, desfazer: desfazer.elemento };
}
