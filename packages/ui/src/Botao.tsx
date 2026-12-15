import { ActivityIndicator, Pressable, StyleSheet, type ViewStyle } from "react-native";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco, raio } from "./tokens";

type Estilo = "cheio" | "tingido" | "simples" | "perigo";

/** Botão iOS: cheio (ação principal), tingido, simples (texto) ou perigo. */
export function Botao({
  titulo,
  aoTocar,
  estilo = "cheio",
  carregando,
  desativado,
  largo = true,
  style,
}: {
  titulo: string;
  aoTocar: () => void;
  estilo?: Estilo;
  carregando?: boolean;
  desativado?: boolean;
  largo?: boolean;
  style?: ViewStyle;
}) {
  const { cor } = useTema();
  const fundo: Record<Estilo, string> = {
    cheio: cor.primaria,
    tingido: cor.primariaSuave,
    simples: "transparent",
    perigo: cor.perigoSuave,
  };
  const texto: Record<Estilo, string> = {
    cheio: cor.primariaContraste,
    tingido: cor.primaria,
    simples: cor.primaria,
    perigo: cor.perigo,
  };
  const bloqueado = desativado || carregando;
  return (
    <Pressable
      onPress={aoTocar}
      disabled={bloqueado}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!bloqueado, busy: !!carregando }}
      style={({ pressed }) => [
        estilos.botao,
        largo ? estilos.largo : null,
        { backgroundColor: fundo[estilo], opacity: bloqueado ? 0.5 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      {carregando ? (
        <ActivityIndicator color={texto[estilo]} />
      ) : (
        <Texto variante="destaque" style={{ color: texto[estilo] }}>
          {titulo}
        </Texto>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  botao: {
    minHeight: 50,
    paddingHorizontal: espaco[5],
    borderRadius: raio.gd,
    alignItems: "center",
    justifyContent: "center",
  },
  largo: { alignSelf: "stretch" },
});
