import { Redirect } from "expo-router";

/** Endereço antigo: a tela agora fica na aba Finanças. */
export default function Antigo() {
  return <Redirect href="/financas/lancamentos" />;
}
