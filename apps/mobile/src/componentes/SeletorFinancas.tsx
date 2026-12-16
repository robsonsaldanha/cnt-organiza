import { Segmentos, useLayout } from "@organiza/ui";
import { router } from "expo-router";
import { View } from "react-native";
import { useContagemConfirmar } from "../lib/contagem";

type Aba = "lancamentos" | "confirmar" | "pagar";

/** No celular, as três telas de dinheiro ficam na aba Finanças com este seletor no topo. */
export function SeletorFinancas({ atual }: { atual: Aba }) {
  const { largo } = useLayout();
  const aConfirmar = useContagemConfirmar();
  if (largo) return null; // no PC a barra lateral já mostra as três
  return (
    <View style={{ marginBottom: 8 }}>
      <Segmentos<Aba>
        opcoes={[
          { valor: "lancamentos", rotulo: "Lançamentos" },
          {
            valor: "confirmar",
            rotulo: aConfirmar > 0 ? `Confirmar (${aConfirmar})` : "Confirmar",
          },
          { valor: "pagar", rotulo: "A pagar" },
        ]}
        valor={atual}
        aoMudar={(v) => router.replace(`/financas/${v}`)}
      />
    </View>
  );
}
