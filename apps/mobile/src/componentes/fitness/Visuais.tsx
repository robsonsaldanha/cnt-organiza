import { espaco, raio, Segmentos, Texto, useTema } from "@organiza/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { AVISO_SAUDE } from "../../lib/fitness";

/** Cores das métricas (sistema iOS). */
export const CORES_FIT = {
  kcal: "#FF2D55",
  proteina: "#FF9500",
  carboidrato: "#34C759",
  gordura: "#AF52DE",
  agua: "#32ADE6",
  treino: "#5856D6",
} as const;

type AbaFit = "hoje" | "treino" | "dieta" | "corpo";

/** Seletor no topo das quatro telas do Fitness. */
export function SeletorFitness({ atual }: { atual: AbaFit }) {
  return (
    <View style={{ marginBottom: espaco[2] }}>
      <Segmentos<AbaFit>
        opcoes={[
          { valor: "hoje", rotulo: "Hoje" },
          { valor: "treino", rotulo: "Treino" },
          { valor: "dieta", rotulo: "Dieta" },
          { valor: "corpo", rotulo: "Corpo" },
        ]}
        valor={atual}
        aoMudar={(v) => router.replace(v === "hoje" ? "/fitness" : `/fitness/${v}`)}
      />
    </View>
  );
}

/** Anel de progresso (estilo Atividade do iPhone). `fracao` pode passar de 1 (volta extra). */
export function Anel({
  fracao,
  cor,
  tamanho = 168,
  espessura = 16,
  children,
}: {
  fracao: number;
  cor: string;
  tamanho?: number;
  espessura?: number;
  children?: ReactNode;
}) {
  const { cor: c } = useTema();
  const r = (tamanho - espessura) / 2;
  const circ = 2 * Math.PI * r;
  const f = Math.max(0, fracao);
  const visivel = Math.min(f, 1);
  return (
    <View
      style={{ width: tamanho, height: tamanho, alignItems: "center", justifyContent: "center" }}
    >
      <Svg width={tamanho} height={tamanho} style={StyleSheet.absoluteFill}>
        <Circle
          cx={tamanho / 2}
          cy={tamanho / 2}
          r={r}
          stroke={c.superficie2}
          strokeWidth={espessura}
          fill="none"
        />
        <Circle
          cx={tamanho / 2}
          cy={tamanho / 2}
          r={r}
          stroke={f > 1 ? "#FF3B30" : cor}
          strokeWidth={espessura}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circ * visivel} ${circ}`}
          transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

/** Barra horizontal de meta (macros, água). */
export function BarraMeta({
  rotulo,
  valor,
  meta,
  unidade,
  cor,
}: {
  rotulo: string;
  valor: number;
  meta: number;
  unidade: string;
  cor: string;
}) {
  const { cor: c } = useTema();
  const f = meta > 0 ? Math.min(1, valor / meta) : 0;
  return (
    <View style={{ gap: 4, flex: 1 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Texto variante="nota">{rotulo}</Texto>
        <Texto variante="nota" cor="suave" style={{ fontVariant: ["tabular-nums"] }}>
          {Math.round(valor)}/{Math.round(meta)} {unidade}
        </Texto>
      </View>
      <View style={[est.trilho, { backgroundColor: c.superficie2 }]}>
        <View
          style={[
            est.cheio,
            { width: `${f * 100}%`, backgroundColor: valor > meta * 1.1 ? "#FF3B30" : cor },
          ]}
        />
      </View>
    </View>
  );
}

/** Cartão branco arredondado (bloco do painel). */
export function Cartao({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { cor } = useTema();
  return <View style={[est.cartao, { backgroundColor: cor.superficie }, style]}>{children}</View>;
}

/** Número grande com legenda (métricas do painel). */
export function Metrica({ valor, rotulo, cor }: { valor: string; rotulo: string; cor?: string }) {
  return (
    <View style={{ alignItems: "center", flex: 1, gap: 2 }}>
      <Texto
        variante="titulo3"
        style={[{ fontVariant: ["tabular-nums"] }, cor ? { color: cor } : null]}
      >
        {valor}
      </Texto>
      <Texto variante="legenda" cor="suave" style={{ textAlign: "center" }}>
        {rotulo}
      </Texto>
    </View>
  );
}

/** Aviso permanente de saúde, no rodapé das telas do Fitness. */
export function AvisoSaude() {
  return (
    <Texto variante="legenda" cor="suave" style={est.aviso}>
      {AVISO_SAUDE}
    </Texto>
  );
}

const est = StyleSheet.create({
  trilho: { height: 8, borderRadius: raio.total, overflow: "hidden" },
  cheio: { height: 8, borderRadius: raio.total },
  cartao: {
    marginHorizontal: espaco[4],
    marginTop: espaco[4],
    borderRadius: raio.grupo,
    padding: espaco[4],
    gap: espaco[3],
  },
  aviso: { marginHorizontal: espaco[5], marginTop: espaco[5], marginBottom: espaco[6] },
});
