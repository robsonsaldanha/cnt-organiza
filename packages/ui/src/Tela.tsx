import { useRef, type ComponentRef, type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLayout } from "./Layout";
import { useTeclado } from "./teclado";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco } from "./tokens";

/**
 * Tela no padrão iOS: título grande, fundo agrupado e conteúdo rolável.
 * No celular e em tela estreita, largura máxima centralizada. No site em tela larga (PC),
 * ocupa a janela inteira (use `Colunas` para dividir o espaço).
 */
export function Tela({
  titulo,
  acao,
  children,
  recarregando,
  aoRecarregar,
  semRolagem,
  larguraMaxima = 720,
  semTopo,
}: {
  titulo?: string;
  acao?: ReactNode;
  children: ReactNode;
  recarregando?: boolean;
  aoRecarregar?: () => void;
  semRolagem?: boolean;
  larguraMaxima?: number;
  semTopo?: boolean;
}) {
  const { cor } = useTema();
  const insets = useSafeAreaInsets();
  const { largo } = useLayout();
  const raiz = useRef<ComponentRef<typeof View>>(null);
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const { altura: teclado, aoRolar } = useTeclado(raiz, rolagem);
  const corpo: ViewStyle = largo
    ? { width: "100%", paddingHorizontal: espaco[4] }
    : { width: "100%", maxWidth: larguraMaxima, alignSelf: "center" };
  const cabecalho = titulo ? (
    <View
      style={[
        estilos.cabecalho,
        { paddingTop: semTopo ? espaco[2] : insets.top + (largo ? espaco[5] : espaco[3]) },
      ]}
    >
      <Texto variante="tituloGrande" style={estilos.titulo} accessibilityRole="header">
        {titulo}
      </Texto>
      {acao}
    </View>
  ) : null;
  if (semRolagem) {
    return (
      <View style={[estilos.raiz, { backgroundColor: cor.fundo }]}>
        <View style={[corpo, { flex: 1 }]}>
          {cabecalho}
          {children}
        </View>
      </View>
    );
  }
  return (
    <View ref={raiz} style={[estilos.raiz, { backgroundColor: cor.fundo }]}>
      <ScrollView
        ref={rolagem}
        onScroll={aoRolar}
        scrollEventThrottle={32}
        style={{ backgroundColor: cor.fundo }}
        contentContainerStyle={{ paddingBottom: insets.bottom + espaco[7] + teclado }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          aoRecarregar ? (
            <RefreshControl
              refreshing={!!recarregando}
              onRefresh={aoRecarregar}
              tintColor={cor.textoSuave}
            />
          ) : undefined
        }
      >
        <View style={corpo}>
          {cabecalho}
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  cabecalho: {
    paddingHorizontal: espaco[4],
    paddingBottom: espaco[2],
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: espaco[3],
  },
  titulo: { flexShrink: 1 },
});
