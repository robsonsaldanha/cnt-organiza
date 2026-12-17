import { gorduraMarinha, imc, mediaMovel } from "@organiza/shared/src/fitness/calculos";
import {
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Linha,
  Segmentos,
  Tela,
  Texto,
  useTema,
} from "@organiza/ui";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { CampoData, CampoLinha } from "../../../../componentes/CampoLinha";
import { GraficoLinha } from "../../../../componentes/fitness/Grafico";
import {
  AvisoSaude,
  Cartao,
  CORES_FIT,
  Metrica,
  SeletorFitness,
} from "../../../../componentes/fitness/Visuais";
import { ErroApi } from "../../../../lib/api";
import { confirmar } from "../../../../lib/dialogo";
import {
  fit,
  lerNum,
  num,
  pesoAtual,
  somarDias,
  type Medida,
  type Perfil,
} from "../../../../lib/fitness";
import { dataBr, hojeIso, lerData } from "../../../../lib/formato";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

type Metrica_ = "pesoKg" | "cinturaCm" | "gorduraPct";
type Periodo = "30" | "90" | "365";

const CAMPOS: { chave: keyof Medida; rotulo: string; unidade: string }[] = [
  { chave: "pesoKg", rotulo: "Peso", unidade: "kg" },
  { chave: "cinturaCm", rotulo: "Cintura", unidade: "cm" },
  { chave: "quadrilCm", rotulo: "Quadril", unidade: "cm" },
  { chave: "peitoCm", rotulo: "Peito", unidade: "cm" },
  { chave: "bracoCm", rotulo: "Braço", unidade: "cm" },
  { chave: "coxaCm", rotulo: "Coxa", unidade: "cm" },
  { chave: "pescocoCm", rotulo: "Pescoço", unidade: "cm" },
  { chave: "gorduraPct", rotulo: "% de gordura", unidade: "%" },
];

/** % de gordura: o informado ou a estimativa da Marinha dos EUA (cintura, pescoço e, nelas, quadril). */
export function gorduraDe(perfil: Perfil, m: Medida): { pct: number; estimado: boolean } | null {
  if (m.gorduraPct != null) return { pct: m.gorduraPct, estimado: false };
  if (m.cinturaCm == null || m.pescocoCm == null) return null;
  const pct = gorduraMarinha({
    sexo: perfil.sexo,
    alturaCm: perfil.alturaCm,
    cinturaCm: m.cinturaCm,
    pescocoCm: m.pescocoCm,
    quadrilCm: m.quadrilCm,
  });
  return pct == null ? null : { pct, estimado: true };
}

export default function FitnessCorpo() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { cor } = useTema();
  const [metrica, setMetrica] = useState<Metrica_>("pesoKg");
  const [periodo, setPeriodo] = useState<Periodo>("90");
  const [aberta, setAberta] = useState<{ id: string | null; data: string; dados: Medida } | null>(
    null,
  );
  const { dados, erro, carregando, recarregar } = useDados(async () => {
    const [perfil, medidas] = await Promise.all([fit.perfil(fid), fit.listar(fid, "medida")]);
    return { perfil: perfil.dados, medidas };
  }, [fid]);

  const perfil = dados?.perfil ?? null;
  const medidas = useMemo(() => dados?.medidas ?? [], [dados?.medidas]);

  const pontos = useMemo(() => {
    if (!perfil) return [];
    const desde = somarDias(hojeIso(), -Number(periodo));
    const lista = medidas
      .filter((m) => m.data && m.data >= desde)
      .map((m) => {
        const v = metrica === "gorduraPct" ? gorduraDe(perfil, m.dados)?.pct : m.dados[metrica];
        return v == null ? null : { data: m.data!, valor: v };
      })
      .filter((p): p is { data: string; valor: number } => !!p);
    // Um ponto por dia (o último registrado).
    const porDia = new Map(lista.map((p) => [p.data, p]));
    return mediaMovel([...porDia.values()], 7);
  }, [medidas, metrica, periodo, perfil]);

  if (carregando && !dados)
    return (
      <Tela titulo="Fitness">
        <SeletorFitness atual="corpo" />
        <Carregando />
      </Tela>
    );

  if (!perfil)
    return (
      <Tela titulo="Fitness" aoRecarregar={recarregar}>
        <SeletorFitness atual="corpo" />
        <Faixa texto="Preencha o perfil na aba Hoje para acompanhar o corpo." tom="info" />
        <AvisoSaude />
      </Tela>
    );

  const peso = pesoAtual(perfil, medidas);
  const comPeso = medidas
    .filter((m) => m.data && m.dados.pesoKg != null)
    .sort((a, b) => a.data!.localeCompare(b.data!));
  const ha30 = comPeso.filter((m) => m.data! <= somarDias(hojeIso(), -30)).pop();
  const variacao = ha30 ? peso - ha30.dados.pesoKg! : null;
  const ultimaGordura = medidas
    .filter((m) => m.data)
    .map((m) => ({ m, g: gorduraDe(perfil, m.dados) }))
    .find((x) => x.g);
  const unidade = metrica === "pesoKg" ? "kg" : metrica === "cinturaCm" ? "cm" : "%";
  const cores: Record<Metrica_, string> = {
    pesoKg: CORES_FIT.treino,
    cinturaCm: CORES_FIT.proteina,
    gorduraPct: CORES_FIT.gordura,
  };

  return (
    <Tela titulo="Fitness" aoRecarregar={recarregar}>
      <SeletorFitness atual="corpo" />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}

      <Cartao style={{ flexDirection: "row", justifyContent: "space-around" }}>
        <Metrica valor={`${num(peso)} kg`} rotulo="Peso" />
        <Metrica
          valor={variacao == null ? "—" : `${variacao > 0 ? "+" : ""}${num(variacao)} kg`}
          rotulo="Em 30 dias"
        />
        <Metrica valor={num(imc(peso, perfil.alturaCm))} rotulo="IMC" />
        <Metrica
          valor={ultimaGordura?.g ? `${num(ultimaGordura.g.pct)}%` : "—"}
          rotulo={ultimaGordura?.g?.estimado ? "Gordura (est.)" : "Gordura"}
        />
      </Cartao>

      <Cartao>
        <Segmentos<Metrica_>
          opcoes={[
            { valor: "pesoKg", rotulo: "Peso" },
            { valor: "cinturaCm", rotulo: "Cintura" },
            { valor: "gorduraPct", rotulo: "% gordura" },
          ]}
          valor={metrica}
          aoMudar={setMetrica}
        />
        <View style={{ height: 12 }} />
        {pontos.length ? (
          <GraficoLinha pontos={pontos} cor={cores[metrica]} unidade={unidade} media />
        ) : (
          <Texto cor="suave" style={{ textAlign: "center", paddingVertical: 32 }}>
            Sem registros no período.
          </Texto>
        )}
        <View style={{ height: 12 }} />
        <Segmentos<Periodo>
          opcoes={[
            { valor: "30", rotulo: "30 dias" },
            { valor: "90", rotulo: "3 meses" },
            { valor: "365", rotulo: "1 ano" },
          ]}
          valor={periodo}
          aoMudar={setPeriodo}
        />
        <Texto variante="legenda" cor="suave" style={{ marginTop: 8 }}>
          A linha forte é a média dos últimos 7 dias: o peso varia de um dia para o outro (água,
          intestino, sal), a tendência é o que importa.
        </Texto>
      </Cartao>

      <Grupo>
        <Linha
          icone="add-circle"
          titulo="Registrar peso e medidas"
          aoTocar={() => setAberta({ id: null, data: hojeIso(), dados: {} })}
        />
        <Linha
          icone="bar-chart"
          corIcone={CORES_FIT.treino}
          titulo="Relatórios"
          seta
          aoTocar={() => router.push("/fitness/relatorios")}
        />
        <Linha
          icone="notifications"
          corIcone="#FF3B30"
          titulo="Lembretes"
          seta
          aoTocar={() => router.push("/fitness/lembretes")}
        />
      </Grupo>

      <Grupo titulo="Histórico">
        {medidas.length === 0 ? (
          <Linha titulo="Nenhum registro ainda" />
        ) : (
          medidas
            .slice(0, 60)
            .map((m) => (
              <Linha
                key={m.id}
                titulo={dataBr(m.data ?? "")}
                subtitulo={resumo(m.dados)}
                valor={m.dados.pesoKg != null ? `${num(m.dados.pesoKg)} kg` : undefined}
                aoTocar={() => setAberta({ id: m.id, data: m.data ?? hojeIso(), dados: m.dados })}
              />
            ))
        )}
      </Grupo>
      <Texto variante="legenda" cor="suave" style={{ marginHorizontal: 20, marginTop: 4 }}>
        % de gordura estimado pelo método da Marinha dos EUA (circunferências) quando não informado.
        É uma estimativa: bioimpedância ou dobras cutâneas com profissional são mais precisas.
      </Texto>
      <AvisoSaude />

      <FormMedida
        fid={fid}
        perfil={perfil}
        estado={aberta}
        aoFechar={() => setAberta(null)}
        aoMudar={() => {
          setAberta(null);
          void recarregar();
        }}
        corSuave={cor.textoSuave}
      />
    </Tela>
  );
}

function resumo(m: Medida): string {
  return CAMPOS.filter((c) => c.chave !== "pesoKg" && m[c.chave] != null)
    .map((c) => `${c.rotulo} ${num(m[c.chave] as number)}${c.unidade === "%" ? "%" : ""}`)
    .join(" · ");
}

const txt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

function FormMedida({
  fid,
  perfil,
  estado,
  aoFechar,
  aoMudar,
  corSuave,
}: {
  fid: string;
  perfil: Perfil;
  estado: { id: string | null; data: string; dados: Medida } | null;
  aoFechar: () => void;
  aoMudar: () => void;
  corSuave: string;
}) {
  const [data, setData] = useState("");
  const [v, setV] = useState<Record<string, string>>({});
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [atual, setAtual] = useState(estado);
  if (estado !== atual) {
    setAtual(estado);
    if (estado) {
      setData(dataBr(estado.data));
      setV(Object.fromEntries(CAMPOS.map((c) => [c.chave, txt(estado.dados[c.chave] as number)])));
      setObs(estado.dados.obs ?? "");
      setErro(null);
    }
  }
  const lido = (k: keyof Medida) => lerNum(v[k] ?? "");
  const estimada = gorduraDe(perfil, {
    cinturaCm: lido("cinturaCm"),
    pescocoCm: lido("pescocoCm"),
    quadrilCm: lido("quadrilCm"),
  });

  async function salvar() {
    if (!estado) return;
    const d = lerData(data);
    if (!d) return setErro("Data inválida (dd/mm/aaaa).");
    if (d > hojeIso()) return setErro("A data não pode ser no futuro.");
    const dados: Medida = { obs: obs.trim() || null };
    for (const c of CAMPOS) {
      const n = lido(c.chave);
      if (n != null && n <= 0) return setErro(`${c.rotulo}: valor inválido.`);
      (dados as Record<string, unknown>)[c.chave] = n;
    }
    if (CAMPOS.every((c) => dados[c.chave] == null))
      return setErro("Preencha ao menos uma medida.");
    try {
      if (estado.id) await fit.salvar(fid, "medida", estado.id, dados, d);
      else await fit.criar(fid, "medida", dados, d);
      aoMudar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    }
  }

  return (
    <Folha
      visivel={!!estado}
      aoFechar={aoFechar}
      titulo={estado?.id ? "Medidas" : "Registrar"}
      acaoTitulo="Salvar"
      aoAcao={() => void salvar()}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <CampoData rotulo="Data" valor={data} aoMudar={setData} />
      </Grupo>
      <Grupo
        titulo="Medidas"
        rodape="Meça sempre do mesmo jeito: cintura na altura do umbigo, pescoço logo abaixo do pomo de adão, quadril na parte mais larga. Pese-se de manhã, em jejum."
      >
        {CAMPOS.map((c) => (
          <CampoLinha
            key={c.chave}
            rotulo={`${c.rotulo} (${c.unidade})`}
            value={v[c.chave] ?? ""}
            onChangeText={(t) => setV((a) => ({ ...a, [c.chave]: t }))}
            keyboardType="decimal-pad"
            maxLength={6}
          />
        ))}
      </Grupo>
      {estimada && lido("gorduraPct") == null ? (
        <Texto style={{ marginHorizontal: 20, color: corSuave }}>
          Gordura estimada (Marinha): {num(estimada.pct)}%
        </Texto>
      ) : null}
      <Grupo titulo="Observação">
        <CampoLinha rotulo="Obs." value={obs} onChangeText={setObs} maxLength={500} />
      </Grupo>
      {estado?.id ? (
        <Grupo>
          <Linha
            titulo="Excluir registro"
            destrutiva
            aoTocar={async () => {
              if (!(await confirmar("Excluir registro?", dataBr(estado.data), "Excluir", true)))
                return;
              await fit.excluir(fid, "medida", estado.id!);
              aoMudar();
            }}
          />
        </Grupo>
      ) : null}
      <View style={{ height: 24 }} />
    </Folha>
  );
}
