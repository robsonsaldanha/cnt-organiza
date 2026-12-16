import { Tela, Vazio } from "@organiza/ui";

export default function Tarefas() {
  return (
    <Tela titulo="Tarefas">
      <Vazio
        icone="checkbox-outline"
        titulo="Em construção"
        texto="Este módulo está sendo construído e chega por atualização."
      />
    </Tela>
  );
}
