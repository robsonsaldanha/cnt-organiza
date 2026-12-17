import { CARDIOS, kcalPorMet } from "@organiza/shared/src/fitness/calculos";
import { recordes, sugerirCarga, volumeSessao } from "@organiza/shared/src/fitness/treino";
import {
  Botao,
  Carregando,
  Faixa,
  Grupo,
  Interruptor,
  Linha,
  Tela,
  Texto,
  espaco,
  raio,
  useTema,
} from "@organiza/ui";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, TextInput, Vibration, View } from "react-native";
import { CampoLinha } from "../../../../componentes/CampoLinha";
import { AvisoSaude, CORES_FIT } from "../../../../componentes/fitness/Visuais";
import { Seletor } from "../../../../componentes/Seletor";
import { ErroApi } from "../../../../lib/api";
import { avisar, confirmar, vibrar } from "../../../../lib/dialogo";
import { fit, lerNum, num, pesoAtual, type ItemFicha, type Sessao } from "../../../../lib/fitness";
import { dataBr, hojeIso } from "../../../../lib/formato";
import { useSessao } from "../../../../lib/sessao";
import { duracao, ultimaVez } from "../../../../lib/treino";
import { useDados } from "../../../../lib/useDados";

/** MET de musculação (moderada a vigorosa), para estimar as calorias da parte de força. */
const MET_MUSCULACAO = 5;

type SerieTela = { carga: string; reps: string; feita: boolean };
type ExTela = Omit<ItemFicha, "series"> & {
  ultima?: { data: string | null; texto: string };
  subir: boolean;
  series: SerieTela[];
};

const txt = (n: number) => String(n).replace(".", ",");

export default function TreinoDoDia() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { cor } = useTema();
  const { ficha: fichaId, dia: diaTxt } = useLocalSearchParams<{ ficha: string; dia: string }>();
  const diaIndice = Number(diaTxt ?? 0);
  const { dados, erro, carregando } = useDados(async () => {
    const [ficha, sessoes, perfil, medidas] = await Promise.all([
      fit.um(fid, "ficha", fichaId),
      fit.listar(fid, "sessao"),
      fit.perfil(fid),
      fit.listar(fid, "medida"),
    ]);
    return { ficha, sessoes, perfil: perfil.dados, medidas };
  }, [fid, fichaId]);

  const [exs, setExs] = useState<ExTela[] | null>(null);
  const [cardioAtiv, setCardioAtiv] = useState<string | null>(null);
  const [cardioMin, setCardioMin] = useState("20");
  const [cardioFeito, setCardioFeito] = useState(false);
  const inicio = useRef(new Date());
  const [agora, setAgora] = useState(Date.now());
  const [descanso, setDescanso] = useState<{ fim: number; total: number } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [resultado, setResultado] = useState<{ novos: string[]; sessao: Sessao } | null>(null);

  const dia = dados?.ficha.dados.dias[diaIndice];

  useEffect(() => {
    if (!dados || !dia || exs) return;
    setExs(
      dia.itens.map((it) => {
        const u = ultimaVez(it.exercicioId, dados.sessoes);
        const sug = sugerirCarga(it, u?.series);
        const feitas = u?.series.filter((s) => s.feita) ?? [];
        return {
          ...it,
          subir: sug.subir,
          ultima: u
            ? { data: u.data, texto: feitas.map((s) => `${txt(s.cargaKg)}×${s.reps}`).join("  ") }
            : undefined,
          series: Array.from({ length: it.series }, () => ({
            carga: sug.cargaKg > 0 ? txt(sug.cargaKg) : "",
            reps: "",
            feita: false,
          })),
        };
      }),
    );
    if (dia.cardio) {
      setCardioAtiv(dia.cardio.atividade);
      setCardioMin(String(dia.cardio.minutos));
    }
  }, [dados, dia, exs]);

  // Relógio da sessão e do descanso.
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (descanso && agora >= descanso.fim) {
      setDescanso(null);
      vibrar("sucesso");
      if (Platform.OS !== "web") Vibration.vibrate([0, 400, 200, 400]);
    }
  }, [agora, descanso]);

  function mudarSerie(i: number, j: number, m: Partial<SerieTela>) {
    setExs((a) =>
      a
        ? a.map((x, k) =>
            k === i ? { ...x, series: x.series.map((s, l) => (l === j ? { ...s, ...m } : s)) } : x,
          )
        : a,
    );
  }

  function marcar(i: number, j: number) {
    const x = exs?.[i];
    const s = x?.series[j];
    if (!x || !s) return;
    if (s.feita) return mudarSerie(i, j, { feita: false });
    const reps = s.reps.trim() ? s.reps : String(x.repMax);
    mudarSerie(i, j, { feita: true, reps });
    vibrar("leve");
    // Bi-set: segue direto para o próximo exercício, sem descanso.
    if (x.biSet && i < (exs?.length ?? 0) - 1) return;
    if (x.descansoSeg > 0)
      setDescanso({ fim: Date.now() + x.descansoSeg * 1000, total: x.descansoSeg });
  }

  const pesoKg = dados?.perfil ? pesoAtual(dados.perfil, dados.medidas) : 70;
  const seg = Math.round((agora - inicio.current.getTime()) / 1000);
  const met = CARDIOS.find((c) => c.id === cardioAtiv)?.met ?? 0;
  const minCardio = Math.max(0, Math.round(lerNum(cardioMin) ?? 0));
  const kcalCardio = cardioFeito && cardioAtiv ? kcalPorMet(met, pesoKg, minCardio) : 0;

  function montar(): Sessao {
    const exercicios = (exs ?? []).map((x) => ({
      exercicioId: x.exercicioId,
      nome: x.nome,
      grupo: x.grupo ?? null,
      mecanica: x.mecanica ?? null,
      repMax: x.repMax,
      series: x.series.map((s) => ({
        cargaKg: Math.max(0, lerNum(s.carga) ?? 0),
        reps: Math.max(0, Math.round(lerNum(s.reps) ?? 0)),
        feita: s.feita,
      })),
    }));
    const minForca = Math.max(0, seg / 60 - (cardioFeito ? minCardio : 0));
    const cardio =
      cardioFeito && cardioAtiv && minCardio > 0
        ? [
            {
              atividade: CARDIOS.find((c) => c.id === cardioAtiv)?.nome ?? cardioAtiv,
              minutos: minCardio,
              kcal: kcalCardio,
            },
          ]
        : [];
    return {
      fichaId,
      diaIndice,
      nomeDia: dia?.nome ?? "Treino",
      inicio: inicio.current.toISOString(),
      duracaoSeg: Math.min(seg, 6 * 3600),
      exercicios,
      cardio,
      kcal: kcalPorMet(MET_MUSCULACAO, pesoKg, minForca) + kcalCardio,
      volumeKg: Math.round(volumeSessao(exercicios)),
      obs: null,
    };
  }

  async function concluir() {
    if (!dados) return;
    const sessao = montar();
    const feitas = sessao.exercicios.some((x) => x.series.some((s) => s.feita));
    if (!feitas && !sessao.cardio.length) {
      avisar("Nada registrado", "Marque ao menos uma série ou o cardio antes de concluir.");
      return;
    }
    setSalvando(true);
    try {
      const antes = new Map(recordes(dados.sessoes).map((r) => [r.exercicioId, r.umRM]));
      const depois = recordes([...dados.sessoes, { data: hojeIso(), dados: sessao }]);
      const novos = depois
        .filter((r) => r.umRM > (antes.get(r.exercicioId) ?? 0) && antes.has(r.exercicioId))
        .map((r) => `${r.nome}: ${num(r.cargaKg)} kg × ${r.reps} (1RM ≈ ${num(r.umRM)} kg)`);
      await fit.criar(fid, "sessao", sessao, hojeIso());
      vibrar("sucesso");
      setResultado({ novos, sessao });
    } catch (e) {
      avisar("Não foi possível salvar", e instanceof ErroApi ? e.message : undefined);
    } finally {
      setSalvando(false);
    }
  }

  async function cancelar() {
    if (await confirmar("Sair do treino?", "O que você marcou não será salvo.", "Sair", true))
      router.back();
  }

  const cabecalho = (
    <Stack.Screen
      options={{
        headerShown: true,
        title: dia?.nome ?? "Treino",
        headerRight: () => (
          <Texto variante="destaque" style={{ fontVariant: ["tabular-nums"] }}>
            {duracao(seg, true)}
          </Texto>
        ),
      }}
    />
  );

  if (resultado)
    return (
      <Tela semTopo>
        {cabecalho}
        <Grupo titulo="Treino concluído 💪">
          <Linha titulo="Duração" valor={duracao(resultado.sessao.duracaoSeg)} />
          <Linha titulo="Volume" valor={`${num(resultado.sessao.volumeKg, 0)} kg`} />
          <Linha titulo="Calorias estimadas" valor={`${num(resultado.sessao.kcal, 0)} kcal`} />
          <Linha
            titulo="Séries feitas"
            valor={String(
              resultado.sessao.exercicios.reduce(
                (s, x) => s + x.series.filter((r) => r.feita).length,
                0,
              ),
            )}
          />
        </Grupo>
        {resultado.novos.length ? (
          <Grupo titulo="Novos recordes 🏆">
            {resultado.novos.map((t) => (
              <Linha key={t} titulo={t} />
            ))}
          </Grupo>
        ) : null}
        <View style={{ margin: 16 }}>
          <Botao titulo="Fechar" largo aoTocar={() => router.back()} />
        </View>
      </Tela>
    );

  if (!dia || !exs)
    return (
      <Tela semTopo>
        {cabecalho}
        {erro ? (
          <Faixa texto={erro} tom="perigo" />
        ) : carregando ? (
          <Carregando />
        ) : (
          <Faixa texto="Dia não encontrado na ficha." tom="alerta" />
        )}
      </Tela>
    );

  const restante = descanso ? Math.max(0, Math.ceil((descanso.fim - agora) / 1000)) : 0;

  return (
    <View style={{ flex: 1 }}>
      <Tela semTopo>
        {cabecalho}
        {exs.map((x, i) => (
          <Grupo
            key={`${x.exercicioId}-${i}`}
            titulo={`${x.biSet ? "Bi-set · " : ""}${x.nome}`}
            rodape={[
              `Meta: ${x.series.length} × ${x.repMin}–${x.repMax}${x.obs ? ` · ${x.obs}` : ""}`,
              x.ultima
                ? `Última vez (${dataBr(x.ultima.data)}): ${x.ultima.texto}`
                : "Primeira vez: escolha uma carga confortável.",
              x.subir ? "Você bateu o topo das repetições: carga aumentada." : "",
            ]
              .filter(Boolean)
              .join("\n")}
          >
            {x.series.map((s, j) => (
              <View key={j} style={[est.serie, { borderBottomColor: cor.separador }]}>
                <Texto variante="nota" cor="suave" style={{ width: 24 }}>
                  {j + 1}
                </Texto>
                <TextInput
                  value={s.carga}
                  onChangeText={(t) => mudarSerie(i, j, { carga: t })}
                  keyboardType="decimal-pad"
                  placeholder="kg"
                  placeholderTextColor={cor.textoDesativado}
                  style={[est.campo, { color: cor.texto, backgroundColor: cor.superficie2 }]}
                  accessibilityLabel={`Carga da série ${j + 1}`}
                />
                <Texto cor="suave">×</Texto>
                <TextInput
                  value={s.reps}
                  onChangeText={(t) => mudarSerie(i, j, { reps: t })}
                  keyboardType="number-pad"
                  placeholder={String(x.repMax)}
                  placeholderTextColor={cor.textoDesativado}
                  style={[est.campo, { color: cor.texto, backgroundColor: cor.superficie2 }]}
                  accessibilityLabel={`Repetições da série ${j + 1}`}
                />
                <Pressable
                  onPress={() => marcar(i, j)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: s.feita }}
                  accessibilityLabel={`Série ${j + 1} feita`}
                  style={[
                    est.check,
                    {
                      borderColor: s.feita ? cor.sucesso : cor.bordaForte,
                      backgroundColor: s.feita ? cor.sucesso : "transparent",
                    },
                  ]}
                >
                  {s.feita ? <Texto cor="contraste">✓</Texto> : null}
                </Pressable>
              </View>
            ))}
            <Linha
              icone="add"
              titulo="Mais uma série"
              aoTocar={() =>
                setExs((a) =>
                  a
                    ? a.map((y, k) =>
                        k === i
                          ? {
                              ...y,
                              series: [
                                ...y.series,
                                {
                                  ...(y.series[y.series.length - 1] ?? { carga: "", reps: "" }),
                                  feita: false,
                                },
                              ],
                            }
                          : y,
                      )
                    : a,
                )
              }
            />
          </Grupo>
        ))}

        <Grupo
          titulo="Cardio"
          rodape={
            cardioAtiv
              ? `Calorias estimadas por MET (${num(met)}): ${num(kcalPorMet(met, pesoKg, minCardio), 0)} kcal`
              : undefined
          }
        >
          <Seletor<string>
            rotulo="Atividade"
            valor={cardioAtiv}
            opcoes={CARDIOS.map((c) => ({ valor: c.id, rotulo: c.nome }))}
            aoMudar={setCardioAtiv}
            permitirNenhum="Sem cardio"
          />
          {cardioAtiv ? (
            <>
              <CampoLinha
                rotulo="Minutos"
                value={cardioMin}
                onChangeText={setCardioMin}
                keyboardType="number-pad"
              />
              <Linha
                titulo="Cardio feito"
                direita={<Interruptor valor={cardioFeito} aoMudar={setCardioFeito} />}
              />
            </>
          ) : null}
        </Grupo>

        <View style={{ margin: 16, gap: 10 }}>
          <Botao
            titulo={salvando ? "Salvando…" : "Concluir treino"}
            largo
            aoTocar={() => void concluir()}
            carregando={salvando}
          />
          <Botao titulo="Cancelar" estilo="simples" largo aoTocar={() => void cancelar()} />
        </View>
        <AvisoSaude />
        <View style={{ height: descanso ? 90 : 0 }} />
      </Tela>

      {descanso ? (
        <View
          style={[est.descanso, { backgroundColor: cor.superficie, borderColor: cor.separador }]}
        >
          <View style={{ flex: 1 }}>
            <Texto variante="legenda" cor="suave">
              Descanso
            </Texto>
            <Texto
              variante="titulo2"
              style={{ fontVariant: ["tabular-nums"], color: CORES_FIT.treino }}
            >
              {duracao(restante, true)}
            </Texto>
            <View style={[est.trilho, { backgroundColor: cor.superficie2 }]}>
              <View
                style={{
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: CORES_FIT.treino,
                  width: `${(restante / descanso.total) * 100}%`,
                }}
              />
            </View>
          </View>
          <Pressable
            onPress={() =>
              setDescanso((d) => (d ? { fim: d.fim + 15000, total: d.total + 15 } : d))
            }
            style={est.botaoDescanso}
            hitSlop={6}
          >
            <Texto cor="primaria" variante="destaque">
              +15s
            </Texto>
          </Pressable>
          <Pressable onPress={() => setDescanso(null)} style={est.botaoDescanso} hitSlop={6}>
            <Texto cor="primaria" variante="destaque">
              Pular
            </Texto>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const est = StyleSheet.create({
  serie: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: espaco[4],
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  campo: {
    flex: 1,
    height: 38,
    borderRadius: raio.md,
    paddingHorizontal: 10,
    fontSize: 17,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  check: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  descanso: {
    position: "absolute",
    left: espaco[3],
    right: espaco[3],
    bottom: espaco[3],
    borderRadius: raio.gd,
    borderWidth: StyleSheet.hairlineWidth,
    padding: espaco[3],
    flexDirection: "row",
    alignItems: "center",
    gap: espaco[3],
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  trilho: { height: 4, borderRadius: 2, marginTop: 6, overflow: "hidden" },
  botaoDescanso: { paddingHorizontal: 8, paddingVertical: 6 },
});
