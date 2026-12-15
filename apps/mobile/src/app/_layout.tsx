import { ProvedorTema, useTema } from "@organiza/ui";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { Stack } from "expo-router/stack";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Atualizador } from "../componentes/Atualizador";
import { ProvedorSessao } from "../lib/sessao";

function Navegacao() {
  const { escuro, cor } = useTema();
  const base = escuro ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...base,
        colors: {
          ...base.colors,
          primary: cor.primaria,
          background: cor.fundo,
          card: cor.superficie,
          text: cor.texto,
          border: cor.separador,
        },
      }}
    >
      <StatusBar style={escuro ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.fundo } }} />
      <Atualizador />
    </ThemeProvider>
  );
}

export default function Raiz() {
  return (
    <SafeAreaProvider>
      <ProvedorTema>
        <ProvedorSessao>
          <Navegacao />
        </ProvedorSessao>
      </ProvedorTema>
    </SafeAreaProvider>
  );
}
