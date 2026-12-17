import {
  ATIVIDADES,
  NOMES_ATIVIDADE,
  NOMES_OBJETIVO,
  NOMES_RITMO,
  OBJETIVOS,
  PISO_KCAL,
  type Atividade,
  type Objetivo,
  type Ritmo,
  type Sexo,
} from "@organiza/shared/src/fitness/calculos";
import {
  EXPERIENCIAS,
  LIMITACOES,
  LOCAIS,
  NOMES_EXPERIENCIA,
  NOMES_LIMITACAO,
  NOMES_LOCAL,
  type Experiencia,
  type Limitacao,
  type Local,
} from "@organiza/shared/src/fitness/listas";
import { Faixa, Folha, Grupo, Interruptor, Linha, Segmentos, Texto } from "@organiza/ui";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { ErroApi } from "../../lib/api";
import { AVISO_SAUDE, lerNum, type Perfil } from "../../lib/fitness";
import { dataBr, hojeIso, lerData } from "../../lib/formato";
import { CampoData, CampoLinha } from "../CampoLinha";
import { Seletor } from "../Seletor";

const txt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

/** Cadastro e edição do perfil de fitness (dados de saúde: só a própria pessoa vê). */
export function FormPerfil({
  visivel,
  inicial,
  aoFechar,
  aoSalvar,
}: {
  visivel: boolean;
  inicial: Perfil | null;
  aoFechar: () => void;
  aoSalvar: (p: Perfil) => Promise<void>;
}) {
  const [sexo, setSexo] = useState<Sexo>("feminino");
  const [nascimento, setNascimento] = useState("");
  const [altura, setAltura] = useState("");
  const [peso, setPeso] = useState("");
  const [atividade, setAtividade] = useState<Atividade | null>("leve");
  const [objetivo, setObjetivo] = useState<Objetivo | null>("perder");
  const [ritmo, setRitmo] = useState<Ritmo>("moderado");
  const [experiencia, setExperiencia] = useState<Experiencia | null>("iniciante");
  const [dias, setDias] = useState("3");
  const [minutos, setMinutos] = useState("60");
  const [local, setLocal] = useState<Local | null>("academia");
  const [limitacoes, setLimitacoes] = useState<Limitacao[]>([]);
  const [manualKcal, setManualKcal] = useState("");
  const [manualP, setManualP] = useState("");
  const [manualC, setManualC] = useState("");
  const [manualG, setManualG] = useState("");
  const [manualAgua, setManualAgua] = useState("");
  const [somarTreino, setSomarTreino] = useState(false);
  const [aceito, setAceito] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!visivel) return;
    const p = inicial;
    setSexo(p?.sexo ?? "feminino");
    setNascimento(p ? dataBr(p.nascimento) : "");
    setAltura(txt(p?.alturaCm));
    setPeso(txt(p?.pesoKg));
    setAtividade(p?.atividade ?? "leve");
    setObjetivo(p?.objetivo ?? "perder");
    setRitmo(p?.ritmo ?? "moderado");
    setExperiencia(p?.experiencia ?? "iniciante");
    setDias(String(p?.diasSemana ?? 3));
    setMinutos(String(p?.minutosTreino ?? 60));
    setLocal(p?.local ?? "academia");
    setLimitacoes(p?.limitacoes ?? []);
    setManualKcal(txt(p?.manual?.kcal));
    setManualP(txt(p?.manual?.proteinaG));
    setManualC(txt(p?.manual?.carboidratoG));
    setManualG(txt(p?.manual?.gorduraG));
    setManualAgua(txt(p?.manual?.aguaMl));
    setSomarTreino(p?.somarTreino ?? false);
    setAceito(!!p?.avisoAceitoEm);
    setErro(null);
  }, [visivel, inicial]);

  async function salvar() {
    setErro(null);
    const nasc = lerData(nascimento);
    if (!nasc || nasc >= hojeIso()) return setErro("Data de nascimento inválida. Use dd/mm/aaaa.");
    const a = lerNum(altura);
    if (!a || a < 100 || a > 250) return setErro("Altura em centímetros (ex.: 168).");
    const p = lerNum(peso);
    if (!p || p < 25 || p > 400) return setErro("Peso em quilos (ex.: 72,5).");
    const d = Number(dias);
    const m = Number(minutos);
    if (!(d >= 1 && d <= 7)) return setErro("Dias de treino por semana: de 1 a 7.");
    if (!(m >= 15 && m <= 240)) return setErro("Tempo por treino: de 15 a 240 minutos.");
    if (!atividade || !objetivo || !experiencia || !local)
      return setErro("Preencha nível de atividade, objetivo, experiência e onde treina.");
    const kcal = lerNum(manualKcal);
    if (kcal != null && kcal < PISO_KCAL[sexo])
      return setErro(`A meta mínima de calorias é ${PISO_KCAL[sexo]} kcal.`);
    if (!aceito) return setErro("Leia o aviso e confirme para continuar.");
    const inteiro = (t: string) => {
      const n = lerNum(t);
      return n == null ? null : Math.round(n);
    };
    const manual = {
      kcal: inteiro(manualKcal),
      proteinaG: inteiro(manualP),
      carboidratoG: inteiro(manualC),
      gorduraG: inteiro(manualG),
      aguaMl: inteiro(manualAgua),
    };
    setSalvando(true);
    try {
      await aoSalvar({
        ...(inicial ?? {}),
        sexo,
        nascimento: nasc,
        alturaCm: a,
        pesoKg: p,
        atividade,
        objetivo,
        ritmo,
        experiencia,
        diasSemana: d,
        minutosTreino: m,
        local,
        limitacoes,
        manual: Object.values(manual).some((v) => v != null) ? manual : null,
        somarTreino,
        avisoAceitoEm: inicial?.avisoAceitoEm ?? new Date().toISOString(),
      });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const alternar = (l: Limitacao) =>
    setLimitacoes((at) => (at.includes(l) ? at.filter((x) => x !== l) : [...at, l]));

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo={inicial ? "Perfil e metas" : "Seu perfil"}
      acaoTitulo={salvando ? "Salvando…" : "Salvar"}
      aoAcao={() => void salvar()}
      acaoDesativada={salvando}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo
        titulo="Você"
        rodape="Usado para estimar o seu gasto de energia (fórmula de Mifflin-St Jeor)."
      >
        <View style={{ paddingVertical: 10 }}>
          <Segmentos<Sexo>
            opcoes={[
              { valor: "feminino", rotulo: "Feminino" },
              { valor: "masculino", rotulo: "Masculino" },
            ]}
            valor={sexo}
            aoMudar={setSexo}
          />
        </View>
        <CampoData rotulo="Nascimento" valor={nascimento} aoMudar={setNascimento} />
        <CampoLinha
          rotulo="Altura (cm)"
          value={altura}
          onChangeText={setAltura}
          keyboardType="decimal-pad"
          placeholder="168"
        />
        <CampoLinha
          rotulo="Peso (kg)"
          value={peso}
          onChangeText={setPeso}
          keyboardType="decimal-pad"
          placeholder="72,5"
        />
      </Grupo>

      <Grupo titulo="Objetivo">
        <Seletor<Atividade>
          rotulo="Atividade no dia a dia"
          valor={atividade}
          opcoes={ATIVIDADES.map((v) => ({ valor: v, rotulo: NOMES_ATIVIDADE[v] }))}
          aoMudar={setAtividade}
        />
        <Seletor<Objetivo>
          rotulo="Objetivo"
          valor={objetivo}
          opcoes={OBJETIVOS.map((v) => ({ valor: v, rotulo: NOMES_OBJETIVO[v] }))}
          aoMudar={setObjetivo}
        />
        {objetivo === "perder" || objetivo === "ganhar" ? (
          <View style={{ paddingVertical: 10, gap: 6 }}>
            <Texto variante="nota" cor="suave" style={{ marginHorizontal: 16 }}>
              Ritmo
            </Texto>
            <Segmentos<Ritmo>
              opcoes={(["lento", "moderado", "rapido"] as const).map((v) => ({
                valor: v,
                rotulo: NOMES_RITMO[v],
              }))}
              valor={ritmo}
              aoMudar={setRitmo}
            />
          </View>
        ) : null}
      </Grupo>

      <Grupo titulo="Treino" rodape="Usado para montar a sua ficha de treino.">
        <Seletor<Experiencia>
          rotulo="Experiência"
          valor={experiencia}
          opcoes={EXPERIENCIAS.map((v) => ({ valor: v, rotulo: NOMES_EXPERIENCIA[v] }))}
          aoMudar={setExperiencia}
        />
        <CampoLinha
          rotulo="Dias por semana"
          value={dias}
          onChangeText={setDias}
          keyboardType="number-pad"
          placeholder="3"
        />
        <CampoLinha
          rotulo="Minutos por treino"
          value={minutos}
          onChangeText={setMinutos}
          keyboardType="number-pad"
          placeholder="60"
        />
        <Seletor<Local>
          rotulo="Onde treina"
          valor={local}
          opcoes={LOCAIS.map((v) => ({ valor: v, rotulo: NOMES_LOCAL[v] }))}
          aoMudar={setLocal}
        />
      </Grupo>

      <Grupo
        titulo="Limitações"
        rodape="Marque onde sente dor ou tem lesão: a ficha evita exercícios que forçam essa região."
      >
        {LIMITACOES.map((l) => (
          <Linha
            key={l}
            titulo={NOMES_LIMITACAO[l]}
            aoTocar={() => alternar(l)}
            direita={
              limitacoes.includes(l) ? (
                <Texto cor="primaria" variante="destaque">
                  ✓
                </Texto>
              ) : undefined
            }
          />
        ))}
      </Grupo>

      {inicial ? (
        <Grupo
          titulo="Metas manuais"
          rodape={`Deixe em branco para usar o cálculo automático. Calorias: no mínimo ${PISO_KCAL[sexo]} kcal.`}
        >
          <CampoLinha
            rotulo="Calorias (kcal)"
            value={manualKcal}
            onChangeText={setManualKcal}
            keyboardType="number-pad"
            placeholder="automático"
          />
          <CampoLinha
            rotulo="Proteína (g)"
            value={manualP}
            onChangeText={setManualP}
            keyboardType="number-pad"
            placeholder="automático"
          />
          <CampoLinha
            rotulo="Carboidrato (g)"
            value={manualC}
            onChangeText={setManualC}
            keyboardType="number-pad"
            placeholder="automático"
          />
          <CampoLinha
            rotulo="Gordura (g)"
            value={manualG}
            onChangeText={setManualG}
            keyboardType="number-pad"
            placeholder="automático"
          />
          <CampoLinha
            rotulo="Água (ml)"
            value={manualAgua}
            onChangeText={setManualAgua}
            keyboardType="number-pad"
            placeholder="automático"
          />
          <Linha
            titulo="Somar calorias do treino à meta"
            direita={<Interruptor valor={somarTreino} aoMudar={setSomarTreino} />}
          />
        </Grupo>
      ) : null}

      <Grupo titulo="Aviso importante">
        <View style={{ padding: 16 }}>
          <Texto variante="nota">{AVISO_SAUDE}</Texto>
        </View>
        <Linha
          titulo="Li e entendi"
          direita={
            <Interruptor
              valor={aceito}
              aoMudar={setAceito}
              desativado={!!inicial?.avisoAceitoEm}
              acessibilidade="Li e entendi o aviso"
            />
          }
        />
      </Grupo>
      <View style={{ height: 32 }} />
    </Folha>
  );
}
