import { Tela, Vazio } from "@organiza/ui";
import { AvisoSaude, SeletorFitness } from "../../../../componentes/fitness/Visuais";

export default function FitnessDieta() {
  return (
    <Tela titulo="Fitness">
      <SeletorFitness atual="dieta" />
      <Vazio
        icone="construct-outline"
        titulo="Chega na próxima atualização"
        texto="Esta parte do Fitness está sendo construída e chega pela atualização automática."
      />
      <AvisoSaude />
    </Tela>
  );
}
