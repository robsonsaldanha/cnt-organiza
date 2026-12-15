import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco } from "./tokens";

/**
 * Tela no padrão iOS: título grande, fundo agrupado e conteúdo rolável.
 * Em tela larga (web) o conteúdo fica centralizado com largura máxima.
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
  const corpo: ViewStyle = { width: "100%", maxWidth: larguraMaxima, alignSelf: "center" };
  const cabecalho = titulo ? (
    <View style={[estilos.cabecalho, { paddingTop: semTopo ? espaco[2] : insets.top + espaco[3] }]}>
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
    <ScrollView
      style={{ backgroundColor: cor.fundo }}
      contentContainerStyle={{ paddingBottom: insets.bottom + espaco[7] }}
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
