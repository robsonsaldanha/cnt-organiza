import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco, raio } from "./tokens";

/**
 * Folha iOS (bottom sheet) com alça, título e ações no topo ("Cancelar" / ação principal).
 * Na web vira um painel centralizado.
 */
export function Folha({
  visivel,
  aoFechar,
  titulo,
  acaoTitulo,
  aoAcao,
  acaoDesativada,
  children,
}: {
  visivel: boolean;
  aoFechar: () => void;
  titulo: string;
  acaoTitulo?: string;
  aoAcao?: () => void;
  acaoDesativada?: boolean;
  children: ReactNode;
}) {
  const { cor } = useTema();
  const insets = useSafeAreaInsets();
  const web = Platform.OS === "web";
  return (
    <Modal
      visible={visivel}
      transparent
      animationType={web ? "fade" : "slide"}
      onRequestClose={aoFechar}
    >
      <View style={[estilos.fundo, web ? estilos.fundoWeb : null]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: cor.sobreposicao }]}
          onPress={aoFechar}
          accessibilityLabel="Fechar"
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={[
            estilos.folha,
            web ? estilos.folhaWeb : { paddingBottom: insets.bottom },
            { backgroundColor: cor.fundo },
          ]}
        >
          {!web ? <View style={[estilos.alca, { backgroundColor: cor.bordaForte }]} /> : null}
          <View style={estilos.topo}>
            <Pressable onPress={aoFechar} accessibilityRole="button" hitSlop={10}>
              <Texto cor="primaria">Cancelar</Texto>
            </Pressable>
            <Texto variante="destaque" numberOfLines={1} style={estilos.titulo}>
              {titulo}
            </Texto>
            {acaoTitulo && aoAcao ? (
              <Pressable
                onPress={aoAcao}
                disabled={acaoDesativada}
                accessibilityRole="button"
                hitSlop={10}
              >
                <Texto variante="destaque" cor={acaoDesativada ? "desativado" : "primaria"}>
                  {acaoTitulo}
                </Texto>
              </Pressable>
            ) : (
              <View style={{ width: 64 }} />
            )}
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: espaco[5] }}
          >
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fundo: { flex: 1, justifyContent: "flex-end" },
  fundoWeb: { justifyContent: "center", alignItems: "center", padding: espaco[4] },
  folha: {
    borderTopLeftRadius: raio.folha,
    borderTopRightRadius: raio.folha,
    maxHeight: "92%",
    width: "100%",
  },
  folhaWeb: { borderRadius: raio.folha, maxWidth: 560, maxHeight: "90%", overflow: "hidden" },
  alca: { width: 36, height: 5, borderRadius: 3, alignSelf: "center", marginTop: 6, opacity: 0.5 },
  topo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: espaco[4],
    paddingVertical: espaco[3],
    gap: espaco[3],
  },
  titulo: { flex: 1, textAlign: "center" },
});
