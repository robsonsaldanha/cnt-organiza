import { calcularMetas, PISO_KCAL, type Alerta } from "@organiza/shared/src/fitness/calculos";
import { Botao, Carregando, Faixa, Grupo, Linha, Tela, Texto, Vazio, useTema } from "@organiza/ui";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { FormPerfil } from "../../../../componentes/fitness/FormPerfil";
import {
  Anel,
  AvisoSaude,
  BarraMeta,
  Cartao,
  CORES_FIT,
  Metrica,
  SeletorFitness,
} from "../../../../componentes/fitness/Visuais";
import { fit, num, paraCalculo, pesoAtual, somaDia, type Perfil } from "../../../../lib/fitness";
import { hojeIso } from "../../../../lib/formato";
import { reagendarFitness } from "../../../../lib/lembretesFitness";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

const COPO_ML = 250;

const TEXTO_ALERTA: Record<Alerta, (p: Perfil) => string> = {
  piso: (p) =>
    `Sua meta ficou no mínimo seguro (${PISO_KCAL[p.sexo]} kcal). Para emagrecer mais rápido, aumente a atividade em vez de comer menos.`,
  menor: () =>
    "Menores de 18 anos: o app não sugere dieta para perder peso. Procure um nutricionista ou pediatra.",
  abaixo_do_peso: () =>
    "Seu IMC está abaixo do normal, então o app não sugere déficit de calorias. Procure um profissional.",
  idoso: () =>
    "Acima de 65 anos, converse com um profissional antes de mudar o treino ou a alimentação.",
};

export default function FitnessHoje() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { cor } = useTema();
  const hoje = hojeIso();
  const [editando, setEditando] = useState(false);
  const { dados, erro, carregando, recarregar, setDados } = useDados(async () => {
    const [perfil, medidas, diario, agua, sessoes] = await Promise.all([
      fit.perfil(fid),
      fit.listar(fid, "medida"),
      fit.listar(fid, "diario", hoje, hoje),
      fit.listar(fid, "agua", hoje, hoje),
      fit.listar(fid, "sessao", hoje, hoje),
    ]);
    // Lembretes valem 14 dias: renova ao abrir (só para quem já configurou, para não pedir permissão à toa).
    if (perfil.dados?.lembretes) reagendarFitness(perfil.dados).catch(() => undefined);
    return { perfil: perfil.dados, medidas, diario, aguaMl: agua[0]?.dados.ml ?? 0, sessoes };
  }, [fid, hoje]);

  async function mudarAgua(delta: number) {
    if (!dados) return;
    const ml = Math.max(0, dados.aguaMl + delta);
    setDados({ ...dados, aguaMl: ml });
    try {
      await fit.agua(fid, hoje, ml);
    } catch {
      void recarregar();
    }
  }

  const perfil = dados?.perfil ?? null;
  const formulario = (
    <FormPerfil
      visivel={editando}
      inicial={perfil}
      aoFechar={() => setEditando(false)}
      aoSalvar={async (p) => {
        await fit.salvarPerfil(fid, p);
        setEditando(false);
        void recarregar();
      }}
    />
  );

  if (carregando && !dados)
    return (
      <Tela titulo="Fitness">
        <Carregando />
      </Tela>
    );

  if (!perfil)
    return (
      <Tela titulo="Fitness" aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <Vazio
          icone="barbell-outline"
          titulo="Treino e alimentação com objetivo"
          texto="Conte um pouco sobre você e o app calcula suas calorias, proteínas e água, monta a sua ficha de treino e acompanha a sua evolução. Só você vê os seus dados."
        />
        <View style={{ marginHorizontal: 16 }}>
          <Botao titulo="Começar" largo aoTocar={() => setEditando(true)} />
        </View>
        <AvisoSaude />
        {formulario}
      </Tela>
    );

  const peso = pesoAtual(perfil, dados?.medidas ?? []);
  const metas = calcularMetas(paraCalculo(perfil, peso), hoje);
  const consumido = somaDia(dados?.diario.map((d) => d.dados) ?? []);
  const kcalTreino = (dados?.sessoes ?? []).reduce((s, x) => s + (x.dados.kcal ?? 0), 0);
  const metaKcal = metas.kcal + (perfil.somarTreino ? kcalTreino : 0);
  const restante = metaKcal - consumido.kcal;
  const aguaMl = dados?.aguaMl ?? 0;
  const copos = Math.ceil(metas.aguaMl / COPO_ML);
  const coposBebidos = Math.floor(aguaMl / COPO_ML);

  return (
    <Tela
      titulo="Fitness"
      aoRecarregar={recarregar}
      acao={
        <Pressable onPress={() => setEditando(true)} hitSlop={10} accessibilityRole="button">
          <Texto variante="destaque" cor="primaria">
            Perfil
          </Texto>
        </Pressable>
      }
    >
      <SeletorFitness atual="hoje" />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {metas.alertas.map((a) => (
        <Faixa key={a} texto={TEXTO_ALERTA[a](perfil)} tom="alerta" />
      ))}

      <Cartao style={{ alignItems: "center" }}>
        <Anel fracao={metaKcal > 0 ? consumido.kcal / metaKcal : 0} cor={CORES_FIT.kcal}>
          <Texto variante="titulo1" style={{ fontVariant: ["tabular-nums"] }}>
            {num(Math.abs(restante), 0)}
          </Texto>
          <Texto variante="legenda" cor="suave">
            {restante >= 0 ? "kcal restantes" : "kcal acima"}
          </Texto>
        </Anel>
        <View style={{ flexDirection: "row", alignSelf: "stretch" }}>
          <Metrica valor={num(metaKcal, 0)} rotulo="Meta" />
          <Metrica valor={num(consumido.kcal, 0)} rotulo="Consumido" cor={CORES_FIT.kcal} />
          <Metrica valor={num(kcalTreino, 0)} rotulo="Treino" cor={CORES_FIT.treino} />
        </View>
        <View style={{ alignSelf: "stretch", gap: 10 }}>
          <BarraMeta
            rotulo="Proteína"
            valor={consumido.proteinaG}
            meta={metas.proteinaG}
            unidade="g"
            cor={CORES_FIT.proteina}
          />
          <BarraMeta
            rotulo="Carboidrato"
            valor={consumido.carboidratoG}
            meta={metas.carboidratoG}
            unidade="g"
            cor={CORES_FIT.carboidrato}
          />
          <BarraMeta
            rotulo="Gordura"
            valor={consumido.gorduraG}
            meta={metas.gorduraG}
            unidade="g"
            cor={CORES_FIT.gordura}
          />
        </View>
        <Botao
          titulo="Registrar refeição"
          estilo="tingido"
          largo
          aoTocar={() => router.replace("/fitness/dieta")}
        />
      </Cartao>

      <Cartao>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Texto variante="destaque">Água</Texto>
          <Texto variante="nota" cor="suave" style={{ fontVariant: ["tabular-nums"] }}>
            {num(aguaMl / 1000, 2)} de {num(metas.aguaMl / 1000, 2)} L
          </Texto>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {Array.from({ length: Math.max(copos, coposBebidos) }, (_, i) => (
            <Pressable
              key={i}
              onPress={() => void mudarAgua(i < coposBebidos ? -COPO_ML : COPO_ML)}
              accessibilityRole="button"
              accessibilityLabel={i < coposBebidos ? "Tirar um copo" : "Beber um copo"}
              style={{
                width: 30,
                height: 36,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: CORES_FIT.agua,
                backgroundColor: i < coposBebidos ? CORES_FIT.agua : "transparent",
              }}
            />
          ))}
        </View>
        <Texto variante="legenda" cor="suave">
          Cada copo é 250 ml. Toque para marcar ou desmarcar.
        </Texto>
      </Cartao>

      <Grupo titulo="Treino">
        <Linha
          icone="barbell"
          corIcone={CORES_FIT.treino}
          titulo={perfil.fichaAtivaId ? "Treino de hoje" : "Monte a sua ficha de treino"}
          subtitulo={
            kcalTreino > 0
              ? `Treino registrado hoje · ${num(kcalTreino, 0)} kcal`
              : "Abra a aba Treino para começar"
          }
          seta
          aoTocar={() => router.replace("/fitness/treino")}
        />
      </Grupo>

      <Grupo
        titulo="Seu corpo"
        rodape="Gasto basal: Mifflin-St Jeor. Gasto total: basal × nível de atividade."
      >
        <Linha titulo="Peso atual" valor={`${num(peso)} kg`} />
        <Linha titulo="IMC" valor={`${num(metas.imc)} · ${NOMES_FAIXA[metas.faixaImc]}`} />
        <Linha titulo="Gasto basal" valor={`${num(metas.tmb, 0)} kcal`} />
        <Linha titulo="Gasto total estimado" valor={`${num(metas.gasto, 0)} kcal`} />
        <Linha
          titulo="Meta de calorias"
          valor={`${num(metas.kcal, 0)} kcal${perfil.manual?.kcal ? " (manual)" : ""}`}
        />
        <Linha titulo="Água" valor={`${num(metas.aguaMl / 1000, 2)} L`} />
        <Linha
          titulo="Editar perfil e metas"
          seta
          aoTocar={() => setEditando(true)}
          corValor={cor.primaria}
        />
      </Grupo>
      <AvisoSaude />
      {formulario}
    </Tela>
  );
}

const NOMES_FAIXA = {
  abaixo: "abaixo do normal",
  normal: "normal",
  sobrepeso: "sobrepeso",
  obesidade: "obesidade",
} as const;
