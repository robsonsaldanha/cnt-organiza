import { useTema } from "@organiza/ui";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Moldura das telas de login, ativação e troca de senha: centralizada, estreita. */
export function TelaAcesso({ children }: { children: ReactNode }) {
  const { cor } = useTema();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: cor.fundo }}
    >
      <ScrollView
        contentContainerStyle={[
          estilos.rolagem,
          { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={estilos.coluna}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  rolagem: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 20 },
  coluna: { width: "100%", maxWidth: 420, alignSelf: "center", gap: 14 },
});
