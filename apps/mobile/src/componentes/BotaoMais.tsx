import Ionicons from "@expo/vector-icons/Ionicons";
import { useTema } from "@organiza/ui";
import { Pressable } from "react-native";

/** Botão "+" redondo do cabeçalho. */
export function BotaoMais({ aoTocar, rotulo }: { aoTocar: () => void; rotulo: string }) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: cor.primariaSuave,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
        marginBottom: 4,
      })}
    >
      <Ionicons name="add" size={24} color={cor.primaria} />
    </Pressable>
  );
}
