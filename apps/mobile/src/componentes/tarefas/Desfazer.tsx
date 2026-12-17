import { Texto, useTema } from "@organiza/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Aviso = { texto: string; desfazer: () => Promise<void> | void };

/** Aviso "Concluída · Desfazer" por alguns segundos no rodapé da tela. */
export function useDesfazer(segundos = 5) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mostrar = useCallback(
    (a: Aviso) => {
      if (timer.current) clearTimeout(timer.current);
      setAviso(a);
      timer.current = setTimeout(() => setAviso(null), segundos * 1000);
    },
    [segundos],
  );
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const elemento = aviso ? (
    <BarraDesfazer
      texto={aviso.texto}
      aoDesfazer={async () => {
        setAviso(null);
        await aviso.desfazer();
      }}
    />
  ) : null;
  return { mostrar, elemento };
}

function BarraDesfazer({ texto, aoDesfazer }: { texto: string; aoDesfazer: () => void }) {
  const { cor, escuro } = useTema();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[estilos.fora, { bottom: insets.bottom + 16 }]}>
      <View
        style={[estilos.barra, { backgroundColor: escuro ? cor.superficie2 : "#1c1c1e" }]}
        accessibilityLiveRegion="polite"
      >
        <Texto style={{ color: "#fff", flex: 1 }} numberOfLines={1}>
          {texto}
        </Texto>
        <Pressable onPress={aoDesfazer} accessibilityRole="button" hitSlop={10}>
          <Texto variante="destaque" style={{ color: "#64a8ff" }}>
            Desfazer
          </Texto>
        </Pressable>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  fora: { position: "absolute", left: 0, right: 0, alignItems: "center", paddingHorizontal: 16 },
  barra: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    width: "100%",
    maxWidth: 480,
  },
});
