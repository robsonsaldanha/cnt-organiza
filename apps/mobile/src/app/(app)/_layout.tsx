import { Carregando, useLayout, useTema } from "@organiza/ui";
import { Redirect } from "expo-router";
import { Stack } from "expo-router/stack";
import { View } from "react-native";
import { BarraLateral } from "../../componentes/BarraLateral";
import { useLeitorNotificacoes } from "../../lib/useLeitorNotificacoes";
import { useLembretesTarefas } from "../../lib/useTarefasBase";
import { useSessao } from "../../lib/sessao";

/** Área logada: exige sessão e senha definitiva. */
export default function AreaLogada() {
  const { carregando, eu } = useSessao();
  const { cor } = useTema();
  const { largo } = useLayout();
  useLeitorNotificacoes();
  useLembretesTarefas();
  if (carregando) return <Carregando />;
  if (!eu) return <Redirect href="/entrar" />;
  if (eu.trocaSenha) return <Redirect href="/trocar-senha" />;
  const pilha = (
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
  if (!largo) return pilha;
  // Site no PC: barra lateral fixa + conteúdo ocupando o resto da janela.
  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: cor.fundo }}>
      <BarraLateral />
      <View style={{ flex: 1, minWidth: 0 }}>{pilha}</View>
    </View>
  );
}
