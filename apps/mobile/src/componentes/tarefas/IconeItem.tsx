import { Image } from "react-native";
import { iconeDoItem } from "../../lib/mercadoIcones";
import { IMAGENS_MERCADO } from "../../lib/mercadoIconesImagens";

/** Ícone de um item do mercado (escolhido, pelo nome ou pela categoria). */
export function IconeItem({
  nome,
  icone,
  categoria,
  chave,
  tamanho = 30,
}: {
  nome?: string;
  icone?: string | null;
  categoria?: string | null;
  /** Mostra exatamente esta chave do catálogo. */
  chave?: string;
  tamanho?: number;
}) {
  const k = chave ?? iconeDoItem({ nome: nome ?? "", icone }, categoria);
  return (
    <Image
      source={IMAGENS_MERCADO[k] ?? IMAGENS_MERCADO.carrinho!}
      style={{ width: tamanho, height: tamanho }}
      accessibilityIgnoresInvertColors
    />
  );
}
