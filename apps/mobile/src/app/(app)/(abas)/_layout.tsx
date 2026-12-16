import Ionicons from "@expo/vector-icons/Ionicons";
import { useLayout, useTema, type NomeIcone } from "@organiza/ui";
import { Tabs } from "expo-router/js-tabs";
import { Platform, StyleSheet, type ColorValue } from "react-native";
import { useContagemConfirmar } from "../../../lib/contagem";
import { useSessao } from "../../../lib/sessao";

function icone(nome: NomeIcone, nomeAtivo: NomeIcone) {
  return ({ focused, color }: { focused: boolean; color: ColorValue }) => (
    <Ionicons name={focused ? nomeAtivo : nome} size={25} color={color as string} />
  );
}

/** Tab bar inferior no estilo iOS; no site em tela de PC some (a barra lateral fica em (app)/_layout). */
export default function Abas() {
  const { cor } = useTema();
  const { familia } = useSessao();
  const aConfirmar = useContagemConfirmar();
  const semFamilia = !familia;
  const { largo } = useLayout();
  return (
    <Tabs
      // No PC a navegação é a barra lateral da área logada; aqui some a barra de abas.
      tabBar={largo ? () => null : undefined}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: cor.primaria,
        tabBarInactiveTintColor: "#8e8e93",
        tabBarLabelStyle: { fontSize: 10, fontWeight: "500" },
        tabBarStyle: {
          backgroundColor: cor.barra,
          borderTopColor: cor.separador,
          borderTopWidth: StyleSheet.hairlineWidth,
          ...(Platform.OS === "web" ? { backdropFilter: "saturate(180%) blur(20px)" } : {}),
        },
        sceneStyle: { backgroundColor: cor.fundo },
      }}
    >
      <Tabs.Screen
        name="inicio"
        options={{ title: "Início", tabBarIcon: icone("home-outline", "home") }}
      />
      <Tabs.Screen
        name="financas"
        options={{
          title: "Finanças",
          tabBarIcon: icone("wallet-outline", "wallet"),
          tabBarBadge: aConfirmar > 0 ? aConfirmar : undefined,
          tabBarBadgeStyle: { backgroundColor: "#ff3b30" },
          href: semFamilia ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="tarefas"
        options={{
          title: "Tarefas",
          tabBarIcon: icone("checkbox-outline", "checkbox"),
          href: semFamilia ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="fitness"
        options={{
          title: "Fitness",
          tabBarIcon: icone("barbell-outline", "barbell"),
          href: semFamilia ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="ajustes"
        options={{ title: "Ajustes", tabBarIcon: icone("settings-outline", "settings") }}
      />
    </Tabs>
  );
}
