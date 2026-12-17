import {
  evolucaoCarga,
  resumoSemanas,
  segundaDaSemana,
  volumePorGrupo,
} from "@organiza/shared/src/fitness/relatorios";
import { NOMES_GRUPO, type Grupo as GrupoMuscular } from "@organiza/shared/src/fitness/listas";
import { recordes } from "@organiza/shared/src/fitness/treino";
import { Carregando, Faixa, Grupo, Linha, Segmentos, Tela, Texto } from "@organiza/ui";
import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { GraficoBarras, GraficoLinha } from "../../../../componentes/fitness/Grafico";
import { Cartao, CORES_FIT, Metrica } from "../../../../componentes/fitness/Visuais";
import { fit, metasDoDia, num, somarDias } from "../../../../lib/fitness";
import { dataBr, hojeIso } from "../../../../lib/formato";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

type Semanas = "4" | "8" | "12";

export default function Relatorios() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const [semanas, setSemanas] = useState<Semanas>("8");
  const hoje = hojeIso();
  const de = segundaDaSemana(somarDias(hoje, -(Number(semanas) - 1) * 7));
  const { dados, erro, carregando, recarregar } = useDados(async () => {
    const [perfil, medidas, diario, sessoes] = await Promise.all([
      fit.perfil(fid),
      fit.listar(fid, "medida"),
      fit.listar(fid, "diario", de, hoje),
      fit.listar(fid, "sessao"),
    ]);
    return { perfil: perfil.dados, medidas, diario, sessoes };
  }, [fid, de, hoje]);
  const [exercicio, setExercicio] = useState<string | null>(null);

  const r = useMemo(() => {
    if (!dados?.perfil) return null;
    const meta = metasDoDia(dados.perfil, dados.medidas, [], hoje).metaKcal;
    const sessoesPeriodo = dados.sessoes.filter((s) => s.data && s.data >= de);
    const linhas = resumoSemanas({
      de,
      ate: hoje,
      metaKcal: meta,
      diario: dados.diario.map((d) => ({ data: d.data!, kcal: d.dados.kcal })),
      sessoes: sessoesPeriodo.map((s) => ({
        data: s.data!,
        volumeKg: s.dados.volumeKg,
        duracaoSeg: s.dados.duracaoSeg,
      })),
      pesos: dados.medidas
        .filter((m) => m.data && m.dados.pesoKg != null)
        .map((m) => ({ data: m.data!, valor: m.dados.pesoKg! })),
    });
    const grupos = volumePorGrupo(sessoesPeriodo.map((s) => s.dados));
    const recs = recordes(dados.sessoes);
    return { meta, linhas, grupos, recs };
  }, [dados, de, hoje]);

  const escolhido = exercicio ?? r?.recs[0]?.exercicioId ?? null;
  const evolucao = useMemo(
    () =>
      escolhido && dados
        ? evolucaoCarga(
            dados.sessoes
              .filter((s) => s.data)
              .map((s) => ({ data: s.data!, exercicios: s.dados.exercicios })),
            escolhido,
          )
        : [],
    [dados, escolhido],
  );

  const rotulo = (semana: string) => dataBr(semana).slice(0, 5);
  const comDias = r?.linhas.filter((l) => l.kcalMedia != null) ?? [];
  const aderenciaMedia = comDias.length
    ? Math.round(comDias.reduce((s, l) => s + (l.aderenciaPct ?? 0), 0) / comDias.length)
    : null;
  const totalTreinos = r?.linhas.reduce((s, l) => s + l.treinos, 0) ?? 0;

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "Relatórios" }} />
      <Tela semTopo aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <View style={{ marginHorizontal: 16, marginBottom: 8 }}>
          <Segmentos<Semanas>
            opcoes={[
              { valor: "4", rotulo: "4 semanas" },
              { valor: "8", rotulo: "8 semanas" },
              { valor: "12", rotulo: "12 semanas" },
            ]}
            valor={semanas}
            aoMudar={setSemanas}
          />
        </View>
        {carregando && !dados ? <Carregando /> : null}
        {dados && !dados.perfil ? (
          <Faixa texto="Preencha o perfil na aba Hoje para ver os relatórios." tom="info" />
        ) : null}
        {r ? (
          <>
            <Cartao style={{ flexDirection: "row", justifyContent: "space-around" }}>
              <Metrica valor={`${aderenciaMedia ?? "—"}%`} rotulo="Dias na meta" />
              <Metrica valor={String(totalTreinos)} rotulo="Treinos" />
              <Metrica valor={num(totalTreinos / Number(semanas))} rotulo="Treinos/semana" />
            </Cartao>

            <Grupo titulo="Calorias: média por semana × meta">
              <View style={{ padding: 16 }}>
                <GraficoBarras
                  barras={r.linhas.map((l) => ({ rotulo: rotulo(l.semana), valor: l.kcalMedia }))}
                  cor={CORES_FIT.kcal}
                  meta={r.meta}
                />
                <Texto variante="legenda" cor="suave" style={{ marginTop: 8 }}>
                  Linha tracejada: meta de {num(r.meta, 0)} kcal. Média só dos dias com algo
                  registrado; "na meta" = a até 10% dela.
                </Texto>
              </View>
            </Grupo>

            <Grupo titulo="Semana a semana">
              {[...r.linhas].reverse().map((l) => (
                <Linha
                  key={l.semana}
                  titulo={`Semana de ${dataBr(l.semana).slice(0, 5)}`}
                  subtitulo={[
                    l.kcalMedia != null
                      ? `${num(l.kcalMedia, 0)} kcal/dia · ${l.aderenciaPct}% na meta`
                      : "sem diário",
                    `${l.treinos} treino${l.treinos === 1 ? "" : "s"}${l.minutosTreino ? ` (${l.minutosTreino} min)` : ""}`,
                  ].join(" · ")}
                  valor={l.pesoFim != null ? `${num(l.pesoFim)} kg` : undefined}
                />
              ))}
            </Grupo>

            <Grupo titulo="Treinos por semana">
              <View style={{ padding: 16 }}>
                <GraficoBarras
                  barras={r.linhas.map((l) => ({ rotulo: rotulo(l.semana), valor: l.treinos }))}
                  cor={CORES_FIT.treino}
                  meta={dados?.perfil?.diasSemana}
                />
              </View>
            </Grupo>

            <Grupo
              titulo="Volume por grupo muscular"
              rodape="Séries feitas e carga × repetições no período."
            >
              {r.grupos.length === 0 ? (
                <Linha titulo="Nenhum treino no período" />
              ) : (
                r.grupos.map((g) => (
                  <Linha
                    key={g.grupo}
                    titulo={NOMES_GRUPO[g.grupo as GrupoMuscular] ?? "Outros"}
                    subtitulo={`${g.series} séries`}
                    valor={`${num(g.volumeKg, 0)} kg`}
                  />
                ))
              )}
            </Grupo>

            {r.recs.length ? (
              <Grupo
                titulo="Evolução de carga"
                rodape="1RM estimado (Epley) da melhor série de cada treino."
              >
                <View style={{ padding: 16 }}>
                  {evolucao.length > 1 ? (
                    <GraficoLinha
                      pontos={evolucao.map((p) => ({ data: p.data, valor: p.umRM }))}
                      cor={CORES_FIT.treino}
                      unidade="kg"
                    />
                  ) : (
                    <Texto cor="suave">Faça este exercício mais vezes para ver a evolução.</Texto>
                  )}
                </View>
                {r.recs.slice(0, 15).map((x) => (
                  <Linha
                    key={x.exercicioId}
                    titulo={x.nome}
                    subtitulo={`Recorde: ${num(x.cargaKg)} kg × ${x.reps}`}
                    valor={`${num(x.umRM)} kg`}
                    aoTocar={() => setExercicio(x.exercicioId)}
                    direita={
                      x.exercicioId === escolhido ? <Texto cor="primaria">✓</Texto> : undefined
                    }
                  />
                ))}
              </Grupo>
            ) : null}
          </>
        ) : null}
      </Tela>
    </>
  );
}
