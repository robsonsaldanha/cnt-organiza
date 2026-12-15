import Ionicons from "@expo/vector-icons/Ionicons";
import { useTema, type NomeIcone } from "@organiza/ui";
import { Tabs } from "expo-router/js-tabs";
import { Platform, StyleSheet, type ColorValue } from "react-native";
import { useContagemConfirmar } from "../../../lib/contagem";
import { useSessao } from "../../../lib/sessao";

function icone(nome: NomeIcone, nomeAtivo: NomeIcone) {
  return ({ focused, color }: { focused: boolean; color: ColorValue }) => (
    <Ionicons name={focused ? nomeAtivo : nome} size={25} color={color as string} />
  );
}

/** Tab bar inferior no estilo iOS. */
export default function Abas() {
  const { cor } = useTema();
  const { familia } = useSessao();
  const aConfirmar = useContagemConfirmar();
  const semFamilia = !familia;
  return (
    <Tabs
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
        name="lancamentos"
        options={{
          title: "Lançamentos",
          tabBarIcon: icone("list-outline", "list"),
          href: semFamilia ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="confirmar"
        options={{
          title: "A confirmar",
          tabBarIcon: icone("notifications-outline", "notifications"),
          tabBarBadge: aConfirmar > 0 ? aConfirmar : undefined,
          tabBarBadgeStyle: { backgroundColor: "#ff3b30" },
          href: semFamilia ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="pagar"
        options={{
          title: "A pagar",
          tabBarIcon: icone("calendar-outline", "calendar"),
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
