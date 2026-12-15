import { Carregando, useTema } from "@organiza/ui";
import { Redirect } from "expo-router";
import { Stack } from "expo-router/stack";
import { useLeitorNotificacoes } from "../../lib/useLeitorNotificacoes";
import { useSessao } from "../../lib/sessao";

/** Área logada: exige sessão e senha definitiva. */
export default function AreaLogada() {
  const { carregando, eu } = useSessao();
  const { cor } = useTema();
  useLeitorNotificacoes();
  if (carregando) return <Carregando />;
  if (!eu) return <Redirect href="/entrar" />;
  if (eu.trocaSenha) return <Redirect href="/trocar-senha" />;
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: "Voltar",
        headerTintColor: cor.primaria,
        headerStyle: { backgroundColor: cor.fundo },
        headerTitleStyle: { color: cor.texto },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: cor.fundo },
      }}
    >
      <Stack.Screen name="(abas)" options={{ headerShown: false, title: "" }} />
    </Stack>
  );
}
