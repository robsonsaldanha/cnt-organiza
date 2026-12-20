import { Redirect } from "expo-router";

/** Endereço antigo ("A confirmar" saiu: todo lançamento é manual). */
export default function Antigo() {
  return <Redirect href="/financas/lancamentos" />;
}
