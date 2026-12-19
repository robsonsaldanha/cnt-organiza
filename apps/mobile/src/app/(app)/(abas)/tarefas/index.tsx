import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Carregando,
  Colunas,
  Faixa,
  Grupo,
  Interruptor,
  Linha,
  Segmentos,
  Tela,
  Texto,
  useTema,
  type NomeIcone,
} from "@organiza/ui";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { BotaoMais } from "../../../../componentes/BotaoMais";
import { Seletor } from "../../../../componentes/Seletor";
import { CapturaRapida } from "../../../../componentes/tarefas/CapturaRapida";
import { FolhaLista } from "../../../../componentes/tarefas/FolhaLista";
import { FolhaTarefa } from "../../../../componentes/tarefas/FolhaTarefa";
import { LinhaTarefa } from "../../../../componentes/tarefas/LinhaTarefa";
import { useAcoesTarefa } from "../../../../componentes/tarefas/useAcoesTarefa";
import { diaCurto, hojeIso } from "../../../../lib/formato";
import { tarefas, type Prioridade, type Tarefa } from "../../../../lib/tarefas";
import {
  eMinha,
  NOMES_PRIORIDADE,
  rotuloPrazo,
  visaoEntrada,
  visaoHoje,
  visaoSemana,
} from "../../../../lib/tarefasRegras";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";
import { useTarefasBase } from "../../../../lib/useTarefasBase";

type Visao = "hoje" | "semana" | "entrada";

export default function Tarefas() {
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const eu = familia?.membroId;
  const base = useTarefasBase();
  const [visao, setVisao] = useState<Visao>("hoje");
  const [deTodos, setDeTodos] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [novaLista, setNovaLista] = useState(false);
  const [busca, setBusca] = useState("");
  const [filtroResp, setFiltroResp] = useState<string | null>(null);
  const [filtroEtiqueta, setFiltroEtiqueta] = useState<string | null>(null);
  const [filtroPrioridade, setFiltroPrioridade] = useState<Prioridade | null>(null);
  const [resultados, setResultados] = useState<Tarefa[] | null>(null);
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const hoje = hojeIso();
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => tarefas.listar(fid, { status: "aberta" }),
    [fid],
  );
  const acoes = useAcoesTarefa(() => {
    void recarregar();
    void base.recarregar();
    if (procurando) void procurar();
  });

  const procurando = !!(busca.trim() || filtroResp || filtroEtiqueta || filtroPrioridade);
  async function procurar() {
    try {
      setResultados(
        await tarefas.listar(fid, {
          status: "todas",
          q: busca.trim(),
          responsavelId: filtroResp ?? undefined,
          etiquetaId: filtroEtiqueta ?? undefined,
          prioridade: filtroPrioridade ?? undefined,
        }),
      );
    } catch {
      setResultados([]);
    }
  }
  useEffect(() => {
    if (!procurando) return setResultados(null);
    const t = setTimeout(() => void procurar(), 300);
    return () => clearTimeout(t);
  }, [busca, filtroResp, filtroEtiqueta, filtroPrioridade, fid]);

  const abertas = useMemo(
    () => (dados ?? []).filter((t) => deTodos || visao === "entrada" || eMinha(t, eu)),
    [dados, deTodos, visao, eu],
  );
  const doHoje = visaoHoje(abertas, hoje);
  const daSemana = visaoSemana(abertas, hoje);
  const daEntrada = visaoEntrada(dados ?? []);

  const linha = (t: Tarefa, mostrarLista = true) => (
    <LinhaTarefa
      key={t.id}
      t={t}
      hoje={hoje}
      listas={base.listas}
      etiquetas={base.etiquetas}
      membros={base.membros}
      mostrarLista={mostrarLista}
      aoConcluir={(x) => void acoes.alternar(x)}
      aoAbrir={(x) => setAberta(x.id)}
    />
  );
  const vazio = (texto: string) => [
    <Linha key="vazio" titulo={texto} icone="sunny-outline" corIcone="#34c759" />,
  ];

  const tarefasDaVisao = (
    <>
      <View style={{ marginTop: 12 }}>
        <Segmentos<Visao>
          opcoes={[
            { valor: "hoje", rotulo: doHoje.length ? `Hoje (${doHoje.length})` : "Hoje" },
            { valor: "semana", rotulo: "7 dias" },
            {
              valor: "entrada",
              rotulo: daEntrada.length ? `Entrada (${daEntrada.length})` : "Entrada",
            },
          ]}
          valor={visao}
          aoMudar={setVisao}
        />
      </View>
      <CapturaRapida
        membros={base.membros}
        prazoPadrao={visao === "hoje" ? hoje : undefined}
        aoCriar={async (d) => {
          await tarefas.criar(fid, d);
          acoes.mudou();
        }}
      />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {carregando && !dados ? (
        <Carregando />
      ) : visao === "hoje" ? (
        <Grupo
          titulo="Atrasadas e de hoje"
          rodape={deTodos ? undefined : "Suas e as sem responsável."}
          recuoSeparador={52}
        >
          {doHoje.length ? doHoje.map((t) => linha(t)) : vazio("Nada para hoje. Aproveite!")}
        </Grupo>
      ) : visao === "semana" ? (
        daSemana.length ? (
          daSemana.map((g) => (
            <Grupo
              key={g.dia}
              titulo={`${rotuloPrazo(g.dia, null, hoje)} · ${diaCurto(g.dia)}`}
              recuoSeparador={52}
            >
              {g.tarefas.map((t) => linha(t))}
            </Grupo>
          ))
        ) : (
          <Grupo>{vazio("Nada nos próximos 7 dias.")}</Grupo>
        )
      ) : (
        <Grupo
          titulo="Caixa de entrada"
          rodape="O que você anotou sem lista. Abra a tarefa para pôr numa lista, data ou responsável."
          recuoSeparador={52}
        >
          {daEntrada.length
            ? daEntrada.map((t) => linha(t, false))
            : vazio("Caixa de entrada vazia.")}
        </Grupo>
      )}
      {visao !== "entrada" ? (
        <Grupo>
          <Linha
            titulo="Mostrar as de todos"
            direita={<Interruptor valor={deTodos} aoMudar={setDeTodos} />}
          />
        </Grupo>
      ) : null}
    </>
  );

  const lateral = (
    <>
      <Grupo titulo="Listas" recuoSeparador={58}>
        {[
          ...base.listas.map((l) => (
            <Linha
              key={l.id}
              icone={l.icone as NomeIcone}
              corIcone={l.cor}
              titulo={l.nome}
              subtitulo={[
                l.escopo === "individual" ? "Só minha" : "Da família",
                l.visao === "kanban" ? "kanban" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              valor={l.abertas ? String(l.abertas) : undefined}
              aoTocar={() => router.push({ pathname: "/tarefas/lista", params: { id: l.id } })}
            />
          )),
          <Linha
            key="nova"
            icone="add"
            corIcone="#8e8e93"
            titulo="Nova lista"
            aoTocar={() => setNovaLista(true)}
          />,
        ]}
      </Grupo>
      <Grupo recuoSeparador={58}>
        <Linha
          icone="cart"
          corIcone="#34c759"
          titulo="Mercado"
          valor={(() => {
            const n = (dados ?? []).filter((t) => t.tipo === "mercado").length;
            return n ? String(n) : undefined;
          })()}
          aoTocar={() => router.push("/tarefas/mercado")}
        />
        <Linha
          icone="checkmark-done"
          corIcone="#34c759"
          titulo="Concluídas"
          aoTocar={() => router.push("/tarefas/concluidas")}
        />
        <Linha
          icone="bar-chart"
          corIcone="#af52de"
          titulo="Relatórios"
          aoTocar={() => router.push("/tarefas/relatorio")}
        />
      </Grupo>
    </>
  );

  return (
    <>
      <Tela
        titulo="Tarefas"
        acao={<BotaoMais rotulo="Nova tarefa" aoTocar={() => setAberta("nova")} />}
        aoRecarregar={() => {
          void recarregar();
          void base.recarregar();
        }}
        recarregando={recarregando}
        larguraMaxima={1100}
      >
        <View style={[estilos.busca, { backgroundColor: cor.superficie2 }]}>
          <Ionicons name="search" size={18} color={cor.textoSuave} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Buscar tarefas"
            placeholderTextColor={cor.textoDesativado}
            style={[estilos.campoBusca, { color: cor.texto }]}
            accessibilityLabel="Buscar tarefas"
            returnKeyType="search"
          />
          {busca ? (
            <Ionicons
              name="close-circle"
              size={18}
              color={cor.textoDesativado}
              onPress={() => setBusca("")}
              accessibilityLabel="Limpar busca"
            />
          ) : null}
        </View>
        {mostrarFiltros || procurando ? (
          <Grupo titulo="Filtros">
            <Seletor<string>
              rotulo="Responsável"
              valor={filtroResp}
              aoMudar={setFiltroResp}
              opcoes={base.membros.map((m) => ({ valor: m.id, rotulo: m.nome }))}
              permitirNenhum="Qualquer um"
              vazio="Qualquer um"
            />
            <Seletor<string>
              rotulo="Etiqueta"
              valor={filtroEtiqueta}
              aoMudar={setFiltroEtiqueta}
              opcoes={base.etiquetas.map((e) => ({ valor: e.id, rotulo: `#${e.nome}` }))}
              permitirNenhum="Qualquer uma"
              vazio="Qualquer uma"
            />
            <Seletor<Prioridade>
              rotulo="Prioridade"
              valor={filtroPrioridade}
              aoMudar={setFiltroPrioridade}
              opcoes={(["alta", "media", "baixa"] as Prioridade[]).map((p) => ({
                valor: p,
                rotulo: NOMES_PRIORIDADE[p],
              }))}
              permitirNenhum="Qualquer uma"
              vazio="Qualquer uma"
            />
          </Grupo>
        ) : (
          <View style={estilos.atalhoFiltro}>
            <Texto
              variante="nota"
              cor="primaria"
              onPress={() => setMostrarFiltros(true)}
              accessibilityRole="button"
            >
              Filtrar por responsável, etiqueta ou prioridade
            </Texto>
          </View>
        )}
        {procurando ? (
          <Grupo
            titulo={resultados ? `${resultados.length} encontrada(s)` : "Buscando..."}
            recuoSeparador={52}
          >
            {resultados?.length
              ? resultados.map((t) => linha(t))
              : [<Linha key="nada" titulo={resultados ? "Nada encontrado" : "..."} />]}
          </Grupo>
        ) : (
          <Colunas minima={440}>
            <View>{tarefasDaVisao}</View>
            <View>{lateral}</View>
          </Colunas>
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
      <FolhaLista
        fid={fid}
        lista={null}
        visivel={novaLista}
        aoFechar={() => setNovaLista(false)}
        aoMudar={(l) => {
          void base.recarregar();
          if (l) router.push({ pathname: "/tarefas/lista", params: { id: l.id } });
        }}
      />
    </>
  );
}

const estilos = StyleSheet.create({
  busca: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 4,
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 38,
  },
  campoBusca: { flex: 1, fontSize: 17, paddingVertical: 8 },
  atalhoFiltro: { marginHorizontal: 32, marginTop: 6 },
});
