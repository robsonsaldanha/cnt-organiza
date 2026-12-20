import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco } from "./tokens";

export type NomeIcone = ComponentProps<typeof Ionicons>["name"];

/** Linha de lista iOS: ícone em quadrado colorido, título, subtítulo, valor à direita e seta. */
export function Linha({
  titulo,
  subtitulo,
  valor,
  corValor,
  icone,
  corIcone,
  esquerda,
  aoTocar,
  aoSegurar,
  seta,
  destrutiva,
  direita,
  desativada,
  acessibilidade,
}: {
  titulo: string;
  subtitulo?: string;
  valor?: string;
  corValor?: string;
  icone?: NomeIcone;
  corIcone?: string;
  /** Elemento à esquerda no lugar do ícone (ex.: imagem). */
  esquerda?: ReactNode;
  aoTocar?: () => void;
  /** Toque longo. */
  aoSegurar?: () => void;
  seta?: boolean;
  destrutiva?: boolean;
  direita?: ReactNode;
  desativada?: boolean;
  acessibilidade?: string;
}) {
  const { cor } = useTema();
  const conteudo = (pressionada: boolean) => (
    <View
      style={[
        estilos.linha,
        {
          backgroundColor: pressionada ? cor.superficie2 : "transparent",
          opacity: desativada ? 0.45 : 1,
        },
      ]}
    >
      {icone ? (
        <View style={[estilos.icone, { backgroundColor: corIcone ?? cor.primaria }]}>
          <Ionicons name={icone} size={17} color="#fff" />
        </View>
      ) : (
        esquerda
      )}
      <View style={estilos.meio}>
        <Texto numberOfLines={1} style={destrutiva ? { color: cor.perigo } : undefined}>
          {titulo}
        </Texto>
        {subtitulo ? (
          <Texto variante="nota" cor="suave" numberOfLines={2}>
            {subtitulo}
          </Texto>
        ) : null}
      </View>
      {valor ? (
        <Texto
          cor="suave"
          numberOfLines={1}
          style={[estilos.valor, corValor ? { color: corValor } : null]}
        >
          {valor}
        </Texto>
      ) : null}
      {direita}
      {seta || (aoTocar && seta !== false && !direita) ? (
        <Ionicons name="chevron-forward" size={18} color={cor.textoDesativado} />
      ) : null}
    </View>
  );
  if ((!aoTocar && !aoSegurar) || desativada) return conteudo(false);
  return (
    <Pressable
      onPress={aoTocar}
      onLongPress={aoSegurar}
      accessibilityRole="button"
      accessibilityLabel={acessibilidade ?? titulo}
    >
      {({ pressed }) => conteudo(pressed)}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  linha: {
    minHeight: 48,
    paddingHorizontal: espaco[4],
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: espaco[3],
  },
  icone: { width: 30, height: 30, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  meio: { flex: 1, gap: 2 },
  valor: { maxWidth: "50%", fontVariant: ["tabular-nums"] },
});
