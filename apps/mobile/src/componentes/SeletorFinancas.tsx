import { Segmentos, useLayout } from "@organiza/ui";
import { router } from "expo-router";
import { View } from "react-native";

type Aba = "lancamentos" | "pagar";

/** No celular, as duas telas de dinheiro ficam na aba Finanças com este seletor no topo. */
export function SeletorFinancas({ atual }: { atual: Aba }) {
  const { largo } = useLayout();
  if (largo) return null; // no PC a barra lateral já mostra as duas
  return (
    <View style={{ marginBottom: 8 }}>
      <Segmentos<Aba>
        opcoes={[
          { valor: "lancamentos", rotulo: "Lançamentos" },
          { valor: "pagar", rotulo: "A pagar" },
        ]}
        valor={atual}
        aoMudar={(v) => router.replace(`/financas/${v}`)}
      />
    </View>
  );
}
