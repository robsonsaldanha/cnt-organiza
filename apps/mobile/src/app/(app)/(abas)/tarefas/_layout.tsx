import { useTema } from "@organiza/ui";
import { Stack } from "expo-router/stack";
import { Platform } from "react-native";

/** Tarefas: a tela inicial sem cabeçalho; listas, concluídas e relatório com "Voltar". */
export default function Layout() {
  const { cor } = useTema();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: "Tarefas",
        headerTintColor: cor.primaria,
        headerStyle: { backgroundColor: cor.fundo },
        headerTitleStyle: { color: cor.texto },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: cor.fundo },
        ...(Platform.OS === "web" ? { animation: "none" as const } : {}),
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false, title: "Tarefas" }} />
    </Stack>
  );
}
