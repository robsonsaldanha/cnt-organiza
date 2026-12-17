import {
  Carregando,
  Colunas,
  Faixa,
  Grupo,
  Linha,
  Segmentos,
  Tela,
  Texto,
  useTema,
} from "@organiza/ui";
import { Stack } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { primeiroNome } from "../../../../componentes/tarefas/LinhaTarefa";
import { diaCurto } from "../../../../lib/formato";
import { tarefas } from "../../../../lib/tarefas";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";
import { useTarefasBase } from "../../../../lib/useTarefasBase";

/** Barras horizontais simples (sem biblioteca de gráfico). */
function Barra({
  rotulo,
  valor,
  maximo,
  cor: c,
}: {
  rotulo: string;
  valor: number;
  maximo: number;
  cor: string;
}) {
  const { cor } = useTema();
  return (
    <View style={estilos.barraLinha} accessible accessibilityLabel={`${rotulo}: ${valor}`}>
      <Texto variante="nota" cor="suave" style={estilos.barraRotulo} numberOfLines={1}>
        {rotulo}
      </Texto>
      <View style={[estilos.trilho, { backgroundColor: cor.superficie2 }]}>
        <View
          style={{
            width: `${maximo ? Math.max(2, (valor / maximo) * 100) : 0}%`,
            height: "100%",
            borderRadius: 4,
            backgroundColor: c,
          }}
        />
      </View>
      <Texto variante="nota" style={estilos.barraValor}>
        {valor}
      </Texto>
    </View>
  );
}

export default function Relatorio() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { cor } = useTema();
  const base = useTarefasBase();
  const [semanas, setSemanas] = useState<"4" | "8" | "12" | "26">("8");
  const {
    dados: r,
    erro,
    carregando,
    recarregando,
    recarregar,
  } = useDados(() => tarefas.relatorio(fid, Number(semanas)), [fid, semanas]);
  const nomeMembro = (id: string) =>
    primeiroNome(base.membros.find((m) => m.id === id)?.nome) || "Alguém";
  const nomeLista = (id: string | null) =>
    id ? (base.listas.find((l) => l.id === id)?.nome ?? "Lista excluída") : "Caixa de entrada";
  const nomeEtiqueta = (id: string) => base.etiquetas.find((e) => e.id === id)?.nome;
  const maxSemana = Math.max(0, ...(r?.porSemana.map((s) => s.concluidas) ?? []));
  const totalPrazo = r ? r.prazo.noPrazo + r.prazo.atrasadas : 0;

  return (
    <>
      <Stack.Screen options={{ title: "Relatórios" }} />
      <Tela
        semTopo
        aoRecarregar={() => void recarregar()}
        recarregando={recarregando}
        larguraMaxima={1100}
      >
        <View style={{ marginTop: 4 }}>
          <Segmentos<typeof semanas>
            opcoes={[
              { valor: "4", rotulo: "4 sem." },
              { valor: "8", rotulo: "8 sem." },
              { valor: "12", rotulo: "12 sem." },
              { valor: "26", rotulo: "6 meses" },
            ]}
            valor={semanas}
            aoMudar={setSemanas}
          />
        </View>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !r ? (
          <Carregando />
        ) : r ? (
          <Colunas minima={420}>
            <View>
              <Grupo titulo="Concluídas por semana">
                <View style={estilos.bloco}>
                  {r.porSemana.map((s) => (
                    <Barra
                      key={s.inicio}
                      rotulo={diaCurto(s.inicio)}
                      valor={s.concluidas}
                      maximo={maxSemana}
                      cor={cor.primaria}
                    />
                  ))}
                </View>
              </Grupo>
              <Grupo titulo="Por pessoa">
                {r.porPessoa.length ? (
                  r.porPessoa.map((p) => (
                    <Linha
                      key={p.membroId}
                      icone="person"
                      titulo={nomeMembro(p.membroId)}
                      valor={String(p.concluidas)}
                    />
                  ))
                ) : (
                  <Linha titulo="Nada concluído no período" />
                )}
              </Grupo>
              <Grupo
                titulo="No prazo × atrasadas"
                rodape={r.prazo.semPrazo ? `${r.prazo.semPrazo} concluída(s) sem data.` : undefined}
              >
                <View style={estilos.bloco}>
                  <Barra
                    rotulo="No prazo"
                    valor={r.prazo.noPrazo}
                    maximo={totalPrazo}
                    cor={cor.sucesso}
                  />
                  <Barra
                    rotulo="Atrasadas"
                    valor={r.prazo.atrasadas}
                    maximo={totalPrazo}
                    cor={cor.perigo}
                  />
                </View>
              </Grupo>
            </View>
            <View>
              <Grupo titulo="Rotinas (sequência no prazo)">
                {r.sequencias.length ? (
                  r.sequencias
                    .slice(0, 10)
                    .map((s) => (
                      <Linha
                        key={s.serieId}
                        icone="flame"
                        corIcone={s.atual ? "#ff9500" : "#8e8e93"}
                        titulo={s.titulo}
                        subtitulo={`Melhor: ${s.melhor}`}
                        valor={String(s.atual)}
                      />
                    ))
                ) : (
                  <Linha titulo="Nenhuma rotina ainda" />
                )}
              </Grupo>
              <Grupo titulo="Por lista">
                {r.porLista.map((l) => (
                  <Linha
                    key={l.listaId ?? "entrada"}
                    titulo={nomeLista(l.listaId)}
                    valor={`${l.concluidas} feitas · ${l.abertas} abertas`}
                  />
                ))}
              </Grupo>
              {r.porEtiqueta.some((e) => nomeEtiqueta(e.etiquetaId)) ? (
                <Grupo titulo="Por etiqueta">
                  {r.porEtiqueta
                    .filter((e) => nomeEtiqueta(e.etiquetaId))
                    .map((e) => (
                      <Linha
                        key={e.etiquetaId}
                        titulo={`#${nomeEtiqueta(e.etiquetaId)}`}
                        valor={`${e.concluidas} feitas · ${e.abertas} abertas`}
                      />
                    ))}
                </Grupo>
              ) : null}
              <Grupo titulo="Paradas há mais tempo" rodape="Abertas sem mudança há 7 dias ou mais.">
                {r.paradas.length ? (
                  r.paradas.map((p) => (
                    <Linha
                      key={p.id}
                      icone="hourglass"
                      corIcone="#a2845e"
                      titulo={p.titulo}
                      valor={`${p.dias} dias`}
                    />
                  ))
                ) : (
                  <Linha titulo="Nada parado. Muito bem!" />
                )}
              </Grupo>
            </View>
          </Colunas>
        ) : null}
      </Tela>
    </>
  );
}

const estilos = StyleSheet.create({
  bloco: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  barraLinha: { flexDirection: "row", alignItems: "center", gap: 10 },
  barraRotulo: { width: 64 },
  trilho: { flex: 1, height: 14, borderRadius: 4, overflow: "hidden" },
  barraValor: { width: 28, textAlign: "right", fontVariant: ["tabular-nums"] },
});
