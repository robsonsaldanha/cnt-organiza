import { CARDIOS } from "@organiza/shared/src/fitness/calculos";
import { sugerirTrocas } from "@organiza/shared/src/fitness/treino";
import {
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Interruptor,
  Linha,
  Segmentos,
  Tela,
  Texto,
} from "@organiza/ui";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { CampoLinha } from "../../../../componentes/CampoLinha";
import { EscolherExercicio } from "../../../../componentes/fitness/EscolherExercicio";
import { Seletor } from "../../../../componentes/Seletor";
import { ErroApi } from "../../../../lib/api";
import { avisar, confirmar } from "../../../../lib/dialogo";
import { fit, lerNum, type DiaFicha, type Ficha, type ItemFicha } from "../../../../lib/fitness";
import { useSessao } from "../../../../lib/sessao";
import { bibliotecaCompleta, type ExercicioDaLista } from "../../../../lib/treino";
import { useDados } from "../../../../lib/useDados";

const LETRAS = "ABCDEFG";

function itemDe(x: ExercicioDaLista): ItemFicha {
  const composto = x.mecanica === "composto";
  return {
    exercicioId: x.id,
    nome: x.nome,
    grupo: x.grupo,
    mecanica: x.mecanica,
    series: 3,
    repMin: composto ? 8 : 10,
    repMax: composto ? 12 : 15,
    cargaKg: null,
    descansoSeg: composto ? 90 : 60,
    obs: null,
    biSet: null,
  };
}

export default function EditarFicha() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { id } = useLocalSearchParams<{ id: string }>();
  const { dados, erro, carregando } = useDados(async () => {
    const [registro, proprios, perfil] = await Promise.all([
      fit.um(fid, "ficha", id),
      fit.listar(fid, "exercicio"),
      fit.perfil(fid),
    ]);
    return { registro, proprios, perfil: perfil.dados };
  }, [fid, id]);
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [dia, setDia] = useState(0);
  const [mudou, setMudou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [escolher, setEscolher] = useState<{ troca: number | null } | null>(null);
  const [editarItem, setEditarItem] = useState<number | null>(null);
  const biblioteca = useMemo(() => bibliotecaCompleta(dados?.proprios ?? []), [dados?.proprios]);

  useEffect(() => {
    if (dados && !ficha) setFicha(dados.registro.dados);
  }, [dados, ficha]);

  function mudar(f: (atual: Ficha) => Ficha) {
    setFicha((a) => (a ? f(a) : a));
    setMudou(true);
  }
  const mudarDia = (f: (d: DiaFicha) => DiaFicha) =>
    mudar((a) => ({ ...a, dias: a.dias.map((d, i) => (i === dia ? f(d) : d)) }));

  async function salvar() {
    if (!ficha) return;
    setSalvando(true);
    try {
      await fit.salvar(fid, "ficha", id, ficha);
      setMudou(false);
      router.back();
    } catch (e) {
      avisar("Não foi possível salvar", e instanceof ErroApi ? e.message : undefined);
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (
      !(await confirmar(
        "Excluir ficha?",
        "Os treinos já registrados continuam no histórico.",
        "Excluir",
        true,
      ))
    )
      return;
    await fit.excluir(fid, "ficha", id);
    if (dados?.perfil?.fichaAtivaId === id)
      await fit.salvarPerfil(fid, { ...dados.perfil, fichaAtivaId: null });
    router.back();
  }

  const cabecalho = (
    <Stack.Screen
      options={{
        headerShown: true,
        title: "Ficha",
        headerRight: () => (
          <Pressable onPress={() => void salvar()} disabled={salvando || !mudou} hitSlop={10}>
            <Texto variante="destaque" cor={mudou ? "primaria" : "desativado"}>
              {salvando ? "Salvando…" : "Salvar"}
            </Texto>
          </Pressable>
        ),
      }}
    />
  );

  if (!ficha)
    return (
      <Tela semTopo>
        {cabecalho}
        {erro ? <Faixa texto={erro} tom="perigo" /> : carregando ? <Carregando /> : null}
      </Tela>
    );

  const d = ficha.dias[Math.min(dia, ficha.dias.length - 1)]!;
  const itemAberto = editarItem != null ? d.itens[editarItem] : undefined;
  const local = dados?.perfil
    ? { local: dados.perfil.local, limitacoes: dados.perfil.limitacoes }
    : { local: "academia" as const, limitacoes: [] };
  const trocaDe = escolher?.troca != null ? d.itens[escolher.troca] : undefined;
  const sugestoes = trocaDe
    ? (sugerirTrocas(trocaDe.exercicioId, biblioteca, local) as ExercicioDaLista[])
    : undefined;

  const mover = (i: number, delta: number) =>
    mudarDia((x) => {
      const itens = [...x.itens];
      const j = i + delta;
      if (j < 0 || j >= itens.length) return x;
      [itens[i], itens[j]] = [itens[j]!, itens[i]!];
      return { ...x, itens };
    });

  return (
    <Tela semTopo>
      {cabecalho}
      {mudou ? <Faixa texto="Alterações não salvas. Toque em Salvar." tom="info" /> : null}
      <Grupo>
        <CampoLinha
          rotulo="Nome"
          value={ficha.nome}
          onChangeText={(t) => mudar((a) => ({ ...a, nome: t }))}
          maxLength={60}
        />
      </Grupo>

      <View style={{ marginTop: 16 }}>
        <Segmentos<string>
          opcoes={[
            ...ficha.dias.map((_, i) => ({ valor: String(i), rotulo: LETRAS[i]! })),
            ...(ficha.dias.length < 7 ? [{ valor: "+", rotulo: "+" }] : []),
          ]}
          valor={String(dia)}
          aoMudar={(v) => {
            if (v === "+") {
              const n = ficha.dias.length;
              mudar((a) => ({ ...a, dias: [...a.dias, { nome: LETRAS[n]!, itens: [] }] }));
              setDia(n);
            } else setDia(Number(v));
          }}
        />
      </View>

      <Grupo titulo={`Dia ${LETRAS[dia]}`}>
        <CampoLinha
          rotulo="Nome do dia"
          value={d.nome}
          onChangeText={(t) => mudarDia((x) => ({ ...x, nome: t }))}
          maxLength={40}
        />
      </Grupo>

      <Grupo
        titulo="Exercícios"
        rodape="Toque para editar séries, repetições, carga e descanso. Setas mudam a ordem."
      >
        {d.itens.map((it, i) => (
          <Linha
            key={`${it.exercicioId}-${i}`}
            titulo={`${it.biSet ? "⇄ " : ""}${it.nome}`}
            subtitulo={`${it.series} × ${it.repMin}–${it.repMax}${it.cargaKg ? ` · ${String(it.cargaKg).replace(".", ",")} kg` : ""} · descanso ${it.descansoSeg}s`}
            aoTocar={() => setEditarItem(i)}
            direita={
              <View style={{ flexDirection: "row", gap: 14 }}>
                <Pressable onPress={() => mover(i, -1)} hitSlop={8} accessibilityLabel="Subir">
                  <Texto cor={i === 0 ? "desativado" : "primaria"}>▲</Texto>
                </Pressable>
                <Pressable onPress={() => mover(i, 1)} hitSlop={8} accessibilityLabel="Descer">
                  <Texto cor={i === d.itens.length - 1 ? "desativado" : "primaria"}>▼</Texto>
                </Pressable>
              </View>
            }
          />
        ))}
        <Linha
          icone="add-circle"
          titulo="Adicionar exercício"
          aoTocar={() => setEscolher({ troca: null })}
        />
      </Grupo>

      <Grupo titulo="Cardio no fim">
        <Seletor<string>
          rotulo="Atividade"
          valor={d.cardio?.atividade ?? null}
          opcoes={CARDIOS.map((c) => ({ valor: c.id, rotulo: c.nome }))}
          aoMudar={(v) =>
            mudarDia((x) => ({
              ...x,
              cardio: v ? { atividade: v, minutos: x.cardio?.minutos ?? 20 } : null,
            }))
          }
          permitirNenhum="Sem cardio"
        />
        {d.cardio ? (
          <CampoLinha
            rotulo="Minutos"
            value={String(d.cardio.minutos)}
            keyboardType="number-pad"
            onChangeText={(t) => {
              const n = Math.max(1, Math.min(240, Math.round(lerNum(t) ?? 1)));
              mudarDia((x) => ({ ...x, cardio: x.cardio ? { ...x.cardio, minutos: n } : null }));
            }}
          />
        ) : null}
      </Grupo>

      <Grupo>
        {ficha.dias.length > 1 ? (
          <Linha
            titulo={`Remover o dia ${LETRAS[dia]}`}
            destrutiva
            aoTocar={() => {
              mudar((a) => ({ ...a, dias: a.dias.filter((_, i) => i !== dia) }));
              setDia(Math.max(0, dia - 1));
            }}
          />
        ) : null}
        <Linha titulo="Excluir ficha" destrutiva aoTocar={() => void excluir()} />
      </Grupo>
      <View style={{ height: 32 }} />

      <EscolherExercicio
        visivel={!!escolher}
        titulo={trocaDe ? `Trocar ${trocaDe.nome}` : "Adicionar exercício"}
        lista={biblioteca}
        sugestoes={sugestoes}
        aoFechar={() => setEscolher(null)}
        aoEscolher={(x) => {
          const troca = escolher?.troca;
          mudarDia((dd) => {
            if (troca == null) return { ...dd, itens: [...dd.itens, itemDe(x)] };
            return {
              ...dd,
              itens: dd.itens.map((it, i) =>
                i === troca
                  ? {
                      ...it,
                      exercicioId: x.id,
                      nome: x.nome,
                      grupo: x.grupo,
                      mecanica: x.mecanica,
                      cargaKg: null,
                    }
                  : it,
              ),
            };
          });
          setEscolher(null);
        }}
      />

      <EditarItem
        item={itemAberto}
        temProximo={editarItem != null && editarItem < d.itens.length - 1}
        aoFechar={() => setEditarItem(null)}
        aoSalvar={(novo) => {
          const i = editarItem!;
          mudarDia((dd) => ({ ...dd, itens: dd.itens.map((it, j) => (j === i ? novo : it)) }));
          setEditarItem(null);
        }}
        aoTrocar={() => {
          const i = editarItem;
          setEditarItem(null);
          setEscolher({ troca: i });
        }}
        aoRemover={() => {
          const i = editarItem!;
          mudarDia((dd) => ({ ...dd, itens: dd.itens.filter((_, j) => j !== i) }));
          setEditarItem(null);
        }}
      />
    </Tela>
  );
}

function EditarItem({
  item,
  temProximo,
  aoFechar,
  aoSalvar,
  aoTrocar,
  aoRemover,
}: {
  item: ItemFicha | undefined;
  temProximo: boolean;
  aoFechar: () => void;
  aoSalvar: (i: ItemFicha) => void;
  aoTrocar: () => void;
  aoRemover: () => void;
}) {
  const [series, setSeries] = useState("");
  const [repMin, setRepMin] = useState("");
  const [repMax, setRepMax] = useState("");
  const [carga, setCarga] = useState("");
  const [descanso, setDescanso] = useState("");
  const [obs, setObs] = useState("");
  const [biSet, setBiSet] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setSeries(String(item.series));
    setRepMin(String(item.repMin));
    setRepMax(String(item.repMax));
    setCarga(item.cargaKg != null ? String(item.cargaKg).replace(".", ",") : "");
    setDescanso(String(item.descansoSeg));
    setObs(item.obs ?? "");
    setBiSet(!!item.biSet);
    setErro(null);
  }, [item]);

  function salvar() {
    if (!item) return;
    const s = Math.round(lerNum(series) ?? 0);
    const a = Math.round(lerNum(repMin) ?? 0);
    const b = Math.round(lerNum(repMax) ?? 0);
    const desc = Math.round(lerNum(descanso) ?? -1);
    const c = lerNum(carga);
    if (s < 1 || s > 12) return setErro("Séries: de 1 a 12.");
    if (a < 1 || b < a || b > 100) return setErro("Repetições: mínimo e máximo de 1 a 100.");
    if (desc < 0 || desc > 900) return setErro("Descanso: de 0 a 900 segundos.");
    if (c != null && (c < 0 || c > 1000)) return setErro("Carga inválida.");
    aoSalvar({
      ...item,
      series: s,
      repMin: a,
      repMax: b,
      descansoSeg: desc,
      cargaKg: c,
      obs: obs.trim() || null,
      biSet: biSet && temProximo ? 1 : null,
    });
  }

  return (
    <Folha
      visivel={!!item}
      aoFechar={aoFechar}
      titulo={item?.nome ?? ""}
      acaoTitulo="OK"
      aoAcao={salvar}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <CampoLinha
          rotulo="Séries"
          value={series}
          onChangeText={setSeries}
          keyboardType="number-pad"
        />
        <CampoLinha
          rotulo="Repetições (mín.)"
          value={repMin}
          onChangeText={setRepMin}
          keyboardType="number-pad"
        />
        <CampoLinha
          rotulo="Repetições (máx.)"
          value={repMax}
          onChangeText={setRepMax}
          keyboardType="number-pad"
        />
        <CampoLinha
          rotulo="Carga inicial (kg)"
          value={carga}
          onChangeText={setCarga}
          keyboardType="decimal-pad"
          placeholder="opcional"
        />
        <CampoLinha
          rotulo="Descanso (segundos)"
          value={descanso}
          onChangeText={setDescanso}
          keyboardType="number-pad"
        />
        <CampoLinha
          rotulo="Observação"
          value={obs}
          onChangeText={setObs}
          maxLength={300}
          placeholder="opcional"
        />
      </Grupo>
      <Grupo rodape="Bi-set: faz este e o próximo em sequência, sem descanso entre eles.">
        <Linha
          titulo="Bi-set com o próximo"
          direita={
            <Interruptor valor={biSet && temProximo} aoMudar={setBiSet} desativado={!temProximo} />
          }
        />
      </Grupo>
      <Grupo>
        <Linha icone="swap-horizontal" titulo="Trocar exercício" aoTocar={aoTrocar} />
        <Linha titulo="Remover da ficha" destrutiva aoTocar={aoRemover} />
      </Grupo>
    </Folha>
  );
}
