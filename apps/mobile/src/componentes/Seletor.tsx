import Ionicons from "@expo/vector-icons/Ionicons";
import { Folha, Grupo, Linha, useTema, type NomeIcone } from "@organiza/ui";
import { useState } from "react";

export type Opcao<T extends string> = {
  valor: T;
  rotulo: string;
  subtitulo?: string;
  icone?: NomeIcone;
  cor?: string;
};

/** Linha de formulário que abre uma folha com a lista de opções (padrão iOS). */
export function Seletor<T extends string>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  vazio = "Escolher",
  permitirNenhum,
}: {
  rotulo: string;
  valor: T | null;
  opcoes: Opcao<T>[];
  aoMudar: (v: T | null) => void;
  vazio?: string;
  permitirNenhum?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const { cor } = useTema();
  const atual = opcoes.find((o) => o.valor === valor);
  return (
    <>
      <Linha titulo={rotulo} valor={atual?.rotulo ?? vazio} aoTocar={() => setAberto(true)} />
      <Folha visivel={aberto} aoFechar={() => setAberto(false)} titulo={rotulo}>
        <Grupo>
          {[
            ...(permitirNenhum
              ? [
                  <Linha
                    key="__nenhum"
                    titulo={permitirNenhum}
                    direita={
                      valor === null ? (
                        <Ionicons name="checkmark" size={20} color={cor.primaria} />
                      ) : undefined
                    }
                    aoTocar={() => {
                      aoMudar(null);
                      setAberto(false);
                    }}
                    seta={false}
                  />,
                ]
              : []),
            ...opcoes.map((o) => (
              <Linha
                key={o.valor}
                titulo={o.rotulo}
                subtitulo={o.subtitulo}
                icone={o.icone}
                corIcone={o.cor}
                direita={
                  o.valor === valor ? (
                    <Ionicons name="checkmark" size={20} color={cor.primaria} />
                  ) : undefined
                }
                aoTocar={() => {
                  aoMudar(o.valor);
                  setAberto(false);
                }}
                seta={false}
              />
            )),
          ]}
        </Grupo>
      </Folha>
    </>
  );
}
