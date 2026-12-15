import { Children, type ReactNode } from "react";
import { Platform, useWindowDimensions, View } from "react-native";

/** Larguras (px) a partir das quais o site muda de forma. */
export const PONTOS = { largo: 900, amplo: 1280 } as const;

/**
 * Forma da tela. No celular é sempre "compacto". No site:
 * - compacto (< 900): igual ao app, abas embaixo;
 * - largo (900–1279): barra lateral só com ícones, 2 colunas;
 * - amplo (≥ 1280): barra lateral com nomes, 2 ou 3 colunas.
 */
export function useLayout() {
  const { width } = useWindowDimensions();
  const web = Platform.OS === "web";
  const largo = web && width >= PONTOS.largo;
  const amplo = web && width >= PONTOS.amplo;
  return { largo, amplo, largura: width };
}

/**
 * Coloca os filhos lado a lado no site em tela larga (cada coluna com pelo menos
 * `minima` px, quantas couberem); empilhados no celular e em tela estreita.
 */
export function Colunas({ children, minima = 420 }: { children: ReactNode; minima?: number }) {
  const { largo } = useLayout();
  const filhos = Children.toArray(children).filter(Boolean);
  if (!largo) return <>{filhos}</>;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start" }}>
      {filhos.map((f, i) => (
        <View key={i} style={{ flexGrow: 1, flexShrink: 1, flexBasis: minima, minWidth: 0 }}>
          {f}
        </View>
      ))}
    </View>
  );
}
