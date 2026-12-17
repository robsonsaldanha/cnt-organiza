import { useTema } from "@organiza/ui";
import { Stack } from "expo-router/stack";

/** Telas do Fitness. As quatro principais (Hoje, Treino, Dieta, Corpo) não têm cabeçalho; as de
 * detalhe (ficha, treino do dia, biblioteca...) ligam o cabeçalho com botão de voltar. */
export default function Layout() {
  const { cor } = useTema();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "none",
        headerBackTitle: "Voltar",
        headerTintColor: cor.primaria,
        headerStyle: { backgroundColor: cor.fundo },
        headerTitleStyle: { color: cor.texto },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: cor.fundo },
      }}
    />
  );
}
