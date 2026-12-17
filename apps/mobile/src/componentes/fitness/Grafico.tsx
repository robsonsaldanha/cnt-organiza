import { Texto, useTema } from "@organiza/ui";
import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Polyline, Rect } from "react-native-svg";
import { num } from "../../lib/fitness";
import { dataBr } from "../../lib/formato";

const ALTURA = 150;
const PAD = 8;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const curta = (d: string) => dataBr(d).slice(0, 5);

function escala(valores: number[], folga = 0.08) {
  let min = Math.min(...valores);
  let max = Math.max(...valores);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const f = (max - min) * folga;
  return { min: min - f, max: max + f };
}

/**
 * Gráfico de linha por data (peso, medidas, carga). `media` desenha uma segunda linha mais grossa
 * (ex.: média de 7 dias) por cima dos pontos.
 */
export function GraficoLinha({
  pontos,
  cor,
  unidade,
  media,
  casas = 1,
}: {
  pontos: { data: string; valor: number; media?: number }[];
  cor: string;
  unidade: string;
  media?: boolean;
  casas?: number;
}) {
  const { cor: c } = useTema();
  const [largura, setLargura] = useState(0);
  if (pontos.length === 0) return null;
  const ord = [...pontos].sort((a, b) => a.data.localeCompare(b.data));
  const ys = ord.flatMap((p) => (media && p.media != null ? [p.valor, p.media] : [p.valor]));
  const { min, max } = escala(ys);
  const t0 = ms(ord[0]!.data);
  const t1 = ms(ord[ord.length - 1]!.data);
  const x = (d: string) =>
    t1 === t0 ? largura / 2 : PAD + ((ms(d) - t0) / (t1 - t0)) * (largura - 2 * PAD);
  const y = (v: number) => PAD + (1 - (v - min) / (max - min)) * (ALTURA - 2 * PAD);
  const linha = (f: (p: (typeof ord)[number]) => number | undefined) =>
    ord
      .filter((p) => f(p) != null)
      .map((p) => `${x(p.data)},${y(f(p)!)}`)
      .join(" ");
  return (
    <View
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      accessibilityLabel={`Gráfico de ${ord.length} pontos, de ${num(Math.min(...ord.map((p) => p.valor)), casas)} a ${num(Math.max(...ord.map((p) => p.valor)), casas)} ${unidade}`}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Texto variante="legenda" cor="suave">
          máx. {num(max, casas)} {unidade}
        </Texto>
        <Texto variante="legenda" cor="suave">
          mín. {num(min, casas)} {unidade}
        </Texto>
      </View>
      {largura > 0 ? (
        <Svg width={largura} height={ALTURA}>
          {[0.25, 0.5, 0.75].map((f) => (
            <Line
              key={f}
              x1={0}
              x2={largura}
              y1={ALTURA * f}
              y2={ALTURA * f}
              stroke={c.separador}
              strokeWidth={1}
            />
          ))}
          <Polyline
            points={linha((p) => p.valor)}
            stroke={cor}
            strokeOpacity={media ? 0.35 : 1}
            strokeWidth={2}
            fill="none"
          />
          {ord.map((p) => (
            <Circle
              key={p.data}
              cx={x(p.data)}
              cy={y(p.valor)}
              r={3}
              fill={cor}
              fillOpacity={media ? 0.5 : 1}
            />
          ))}
          {media ? (
            <Polyline
              points={linha((p) => p.media)}
              stroke={cor}
              strokeWidth={3}
              strokeLinejoin="round"
              fill="none"
            />
          ) : null}
        </Svg>
      ) : (
        <View style={{ height: ALTURA }} />
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Texto variante="legenda" cor="suave">
          {curta(ord[0]!.data)}
        </Texto>
        <Texto variante="legenda" cor="suave">
          {curta(ord[ord.length - 1]!.data)}
        </Texto>
      </View>
    </View>
  );
}

/** Barras por período (calorias por semana, treinos...) com linha de meta opcional. */
export function GraficoBarras({
  barras,
  cor,
  meta,
}: {
  barras: { rotulo: string; valor: number | null }[];
  cor: string;
  meta?: number | null;
}) {
  const { cor: c } = useTema();
  const [largura, setLargura] = useState(0);
  if (!barras.length) return null;
  const max = Math.max(1, meta ?? 0, ...barras.map((b) => b.valor ?? 0)) * 1.1;
  const passo = largura / barras.length;
  const lb = Math.max(4, Math.min(28, passo * 0.6));
  const y = (v: number) => ALTURA - (v / max) * (ALTURA - PAD);
  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {largura > 0 ? (
        <Svg width={largura} height={ALTURA}>
          {barras.map((b, i) =>
            b.valor ? (
              <Rect
                key={i}
                x={i * passo + (passo - lb) / 2}
                y={y(b.valor)}
                width={lb}
                height={ALTURA - y(b.valor)}
                rx={4}
                fill={cor}
                fillOpacity={meta && b.valor > meta * 1.1 ? 0.55 : 1}
              />
            ) : null,
          )}
          {meta ? (
            <Line
              x1={0}
              x2={largura}
              y1={y(meta)}
              y2={y(meta)}
              stroke={c.textoSuave}
              strokeWidth={1}
              strokeDasharray="4 4"
            />
          ) : null}
        </Svg>
      ) : (
        <View style={{ height: ALTURA }} />
      )}
      <View style={{ flexDirection: "row" }}>
        {barras.map((b, i) => (
          <Texto
            key={i}
            variante="legenda"
            cor="suave"
            style={{ flex: 1, textAlign: "center" }}
            numberOfLines={1}
          >
            {b.rotulo}
          </Texto>
        ))}
      </View>
    </View>
  );
}
