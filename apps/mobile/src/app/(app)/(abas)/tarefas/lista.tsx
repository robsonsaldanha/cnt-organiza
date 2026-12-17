import { Carregando, Faixa, Grupo, Linha, Segmentos, Tela, Texto, Vazio } from "@organiza/ui";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { CapturaRapida } from "../../../../componentes/tarefas/CapturaRapida";
import { FolhaLista } from "../../../../componentes/tarefas/FolhaLista";
import { FolhaTarefa } from "../../../../componentes/tarefas/FolhaTarefa";
import { Kanban } from "../../../../componentes/tarefas/Kanban";
import { LinhaTarefa } from "../../../../componentes/tarefas/LinhaTarefa";
import { useAcoesTarefa } from "../../../../componentes/tarefas/useAcoesTarefa";
import { ErroApi } from "../../../../lib/api";
import { avisar } from "../../../../lib/dialogo";
import { hojeIso } from "../../../../lib/formato";
import { tarefas, type Lista, type Tarefa } from "../../../../lib/tarefas";
import { gruposPorPrazo } from "../../../../lib/tarefasRegras";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";
import { useTarefasBase } from "../../../../lib/useTarefasBase";

/** Uma lista: em lista (agrupada por prazo) ou em kanban. */
export default function TelaLista() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const base = useTarefasBase();
  const [aberta, setAberta] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [verFeitas, setVerFeitas] = useState(false);
  const hoje = hojeIso();
  const { dados, erro, carregando, recarregando, recarregar } = useDados(async () => {
    const [abertas, feitas] = await Promise.all([
      tarefas.listar(fid, { status: "aberta", listaId: id }),
      tarefas.listar(fid, { status: "concluida", listaId: id }),
    ]);
    return { abertas, feitas: feitas.slice(0, 50) };
  }, [fid, id]);
  const acoes = useAcoesTarefa(() => {
    void recarregar();
    void base.recarregar();
  });
  const lista: Lista | undefined = base.listas.find((l) => l.id === id);

  async function mudarVisao(visao: Lista["visao"]) {
    if (!lista) return;
    try {
      await tarefas.editarLista(fid, lista.id, { visao });
      await base.recarregar();
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : undefined);
    }
  }

  async function mover(t: Tarefa, colunaId: string) {
    try {
      await tarefas.mover(fid, t.id, colunaId);
    } catch (e) {
      avisar("Não deu certo", e instanceof ErroApi ? e.message : undefined);
    }
    acoes.mudou();
  }

  const linha = (t: Tarefa) => (
    <LinhaTarefa
      key={t.id}
      t={t}
      hoje={hoje}
      listas={base.listas}
      etiquetas={base.etiquetas}
      membros={base.membros}
      mostrarLista={false}
      aoConcluir={(x) => void acoes.alternar(x)}
      aoAbrir={(x) => setAberta(x.id)}
    />
  );

  const kanban = lista?.visao === "kanban";
  const conteudo =
    carregando && !dados ? (
      <Carregando />
    ) : kanban && lista ? (
      <Kanban
        lista={lista}
        tarefas={[...(dados?.abertas ?? []), ...(dados?.feitas ?? [])]}
        hoje={hoje}
        listas={base.listas}
        etiquetas={base.etiquetas}
        membros={base.membros}
        aoConcluir={(x) => void acoes.alternar(x)}
        aoAbrir={(x) => setAberta(x.id)}
        aoMover={(t, c) => void mover(t, c)}
      />
    ) : (
      <>
        {dados?.abertas.length ? (
          gruposPorPrazo(dados.abertas, hoje).map((g) => (
            <Grupo key={g.titulo} titulo={g.titulo} recuoSeparador={52}>
              {g.tarefas.map(linha)}
            </Grupo>
          ))
        ) : (
          <Vazio
            icone="checkmark-circle-outline"
            titulo="Tudo feito"
            texto="Nenhuma tarefa aberta nesta lista."
          />
        )}
        {dados?.feitas.length ? (
          <Grupo recuoSeparador={52}>
            {[
              <Linha
                key="ver"
                titulo={
                  verFeitas ? "Esconder concluídas" : `Ver concluídas (${dados.feitas.length})`
                }
                aoTocar={() => setVerFeitas((v) => !v)}
              />,
              ...(verFeitas ? dados.feitas.map(linha) : []),
            ]}
          </Grupo>
        ) : null}
      </>
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: lista?.nome ?? "Lista",
          headerRight: () =>
            lista ? (
              <Pressable onPress={() => setEditando(true)} hitSlop={10} accessibilityRole="button">
                <Texto variante="destaque" cor="primaria">
                  {lista.podeEditar ? "Editar" : "Detalhes"}
                </Texto>
              </Pressable>
            ) : null,
        }}
      />
      <Tela
        semTopo
        aoRecarregar={() => void recarregar()}
        recarregando={recarregando}
        larguraMaxima={kanban ? 4000 : 720}
      >
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {lista ? (
          <View style={{ marginTop: 4 }}>
            <Segmentos<Lista["visao"]>
              opcoes={[
                { valor: "lista", rotulo: "Lista" },
                { valor: "kanban", rotulo: "Kanban" },
              ]}
              valor={lista.visao}
              aoMudar={(v) => void mudarVisao(v)}
            />
          </View>
        ) : null}
        <CapturaRapida
          membros={base.membros}
          dica={`Nova tarefa em ${lista?.nome ?? "lista"}`}
          aoCriar={async (d) => {
            await tarefas.criar(fid, { ...d, listaId: id });
            acoes.mudou();
          }}
        />
        {conteudo}
      </Tela>
      {acoes.desfazer}
      <FolhaTarefa
        fid={fid}
        id={aberta}
        base={base}
        listaPadrao={id}
        aoFechar={() => setAberta(null)}
        aoMudar={acoes.mudou}
        aoConcluir={(t) => acoes.alternar(t)}
      />
      <FolhaLista
        fid={fid}
        lista={lista ?? null}
        visivel={editando}
        aoFechar={() => setEditando(false)}
        aoMudar={() => {
          void base.recarregar();
          void recarregar();
        }}
        aoExcluir={() => {
          void base.recarregar();
          router.back();
        }}
      />
    </>
  );
}
