import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Texto } from "./Texto";
import { useTema } from "./tema";
import { espaco, raio } from "./tokens";

/** Lista agrupada "inset grouped" do iOS: cabeçalho em versalete, linhas com separador recuado e rodapé. */
export function Grupo({
  titulo,
  rodape,
  children,
  recuoSeparador = espaco[4],
}: {
  titulo?: string;
  rodape?: string;
  children: ReactNode;
  recuoSeparador?: number;
}) {
  const { cor } = useTema();
  const itens = Children.toArray(children).filter(isValidElement);
  return (
    <View style={estilos.bloco}>
      {titulo ? (
        <Texto variante="nota" cor="suave" style={estilos.titulo}>
          {titulo.toUpperCase()}
        </Texto>
      ) : null}
      {itens.length > 0 ? (
        <View style={[estilos.caixa, { backgroundColor: cor.superficie }]}>
          {itens.map((filho, i) => (
            <Fragment key={filho.key ?? i}>
              {i > 0 ? (
                <View
                  style={{
                    height: StyleSheet.hairlineWidth,
                    marginLeft: recuoSeparador,
                    backgroundColor: cor.separador,
                  }}
                />
              ) : null}
              {filho}
            </Fragment>
          ))}
        </View>
      ) : null}
      {rodape ? (
        <Texto variante="nota" cor="suave" style={estilos.rodape}>
          {rodape}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { marginTop: espaco[5], marginHorizontal: espaco[4] },
  titulo: { marginLeft: espaco[4], marginBottom: 6, letterSpacing: 0.2 },
  caixa: { borderRadius: raio.grupo, overflow: "hidden" },
  rodape: { marginHorizontal: espaco[4], marginTop: 6 },
});
