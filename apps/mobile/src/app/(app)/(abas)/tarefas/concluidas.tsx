import { Carregando, Faixa, Grupo, Tela, Vazio } from "@organiza/ui";
import { Stack } from "expo-router";
import { useState } from "react";
import { FolhaTarefa } from "../../../../componentes/tarefas/FolhaTarefa";
import { LinhaTarefa } from "../../../../componentes/tarefas/LinhaTarefa";
import { useAcoesTarefa } from "../../../../componentes/tarefas/useAcoesTarefa";
import { dataBr, hojeIso } from "../../../../lib/formato";
import { tarefas, type Tarefa } from "../../../../lib/tarefas";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";
import { useTarefasBase } from "../../../../lib/useTarefasBase";

/** Data local (AAAA-MM-DD) de um instante ISO. */
function diaLocal(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Concluídas e puladas, das mais recentes para as mais antigas, por dia. */
export default function Concluidas() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const base = useTarefasBase();
  const [aberta, setAberta] = useState<string | null>(null);
  const hoje = hojeIso();
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => tarefas.listar(fid, { status: "concluida", limite: 300 }),
    [fid],
  );
  const acoes = useAcoesTarefa(() => void recarregar());

  const porDia = new Map<string, Tarefa[]>();
  for (const t of dados ?? []) {
    const d = t.concluidaEm ? diaLocal(t.concluidaEm) : "";
    if (!porDia.has(d)) porDia.set(d, []);
    porDia.get(d)!.push(t);
  }

  return (
    <>
      <Stack.Screen options={{ title: "Concluídas" }} />
      <Tela semTopo aoRecarregar={() => void recarregar()} recarregando={recarregando}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !dados ? (
          <Carregando />
        ) : !dados?.length ? (
          <Vazio
            icone="checkmark-done-outline"
            titulo="Nada concluído ainda"
            texto="O que você concluir aparece aqui."
          />
        ) : (
          [...porDia.entries()].map(([dia, lista]) => (
            <Grupo
              key={dia}
              titulo={dia === hoje ? "Hoje" : dataBr(dia)}
              rodape="Toque na bolinha para reabrir."
              recuoSeparador={52}
            >
              {lista.map((t) => (
                <LinhaTarefa
                  key={t.id}
                  t={t}
                  hoje={hoje}
                  listas={base.listas}
                  etiquetas={base.etiquetas}
                  membros={base.membros}
                  aoConcluir={(x) => void acoes.alternar(x)}
                  aoAbrir={(x) => setAberta(x.id)}
                />
              ))}
            </Grupo>
          ))
        )}
      </Tela>
      {acoes.desfazer}
      <FolhaTarefa
        fid={fid}
        id={aberta}
        base={base}
        aoFechar={() => setAberta(null)}
        aoMudar={acoes.mudou}
        aoConcluir={(t) => acoes.alternar(t)}
      />
    </>
  );
}
