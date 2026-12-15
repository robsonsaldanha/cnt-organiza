import { Pressable, StyleSheet, View } from "react-native";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco } from "./tokens";

/** Controle segmentado iOS. */
export function Segmentos<T extends string>({
  opcoes,
  valor,
  aoMudar,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T;
  aoMudar: (v: T) => void;
}) {
  const { cor, escuro } = useTema();
  return (
    <View
      style={[estilos.trilho, { backgroundColor: escuro ? "#2c2c2e" : "#e4e4e8" }]}
      accessibilityRole="tablist"
    >
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            onPress={() => aoMudar(o.valor)}
            accessibilityRole="tab"
            accessibilityState={{ selected: ativo }}
            style={[
              estilos.opcao,
              ativo
                ? [estilos.ativo, { backgroundColor: escuro ? "#636366" : cor.superficie }]
                : null,
            ]}
          >
            <Texto variante="nota" style={{ fontWeight: ativo ? "600" : "500" }}>
              {o.rotulo}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  trilho: { flexDirection: "row", borderRadius: 9, padding: 2, marginHorizontal: espaco[4] },
  opcao: {
    flex: 1,
    minHeight: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 7,
  },
  ativo: {
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
});
