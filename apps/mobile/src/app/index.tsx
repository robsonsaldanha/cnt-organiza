import { Carregando } from "@organiza/ui";
import { Redirect } from "expo-router";
import { useSessao } from "../lib/sessao";

export default function Inicio() {
  const { carregando, eu } = useSessao();
  if (carregando) return <Carregando />;
  if (!eu) return <Redirect href="/entrar" />;
  if (eu.trocaSenha) return <Redirect href="/trocar-senha" />;
  return <Redirect href="/inicio" />;
}
