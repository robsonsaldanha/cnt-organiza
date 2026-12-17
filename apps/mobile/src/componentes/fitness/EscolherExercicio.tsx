import {
  GRUPOS,
  NOMES_EQUIPAMENTO,
  NOMES_GRUPO,
  type Grupo as GrupoMuscular,
} from "@organiza/shared/src/fitness/listas";
import { Campo, Folha, Grupo, Linha, Texto } from "@organiza/ui";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import type { ExercicioDaLista } from "../../lib/treino";
import { Seletor } from "../Seletor";

const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Lista da biblioteca com busca e filtro por grupo. `sugestoes` aparecem no topo (troca). */
export function ListaExercicios({
  lista,
  aoTocar,
  sugestoes,
}: {
  lista: ExercicioDaLista[];
  aoTocar: (x: ExercicioDaLista) => void;
  sugestoes?: ExercicioDaLista[];
}) {
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState<GrupoMuscular | null>(null);
  const filtrada = useMemo(() => {
    const b = semAcento(busca.trim());
    return lista
      .filter((x) => (!grupo || x.grupo === grupo) && (!b || semAcento(x.nome).includes(b)))
      .sort((a, c) => a.nome.localeCompare(c.nome, "pt-BR"));
  }, [lista, busca, grupo]);
  const linha = (x: ExercicioDaLista) => (
    <Linha
      key={x.id}
      titulo={x.nome}
      subtitulo={`${NOMES_GRUPO[x.grupo]} · ${NOMES_EQUIPAMENTO[x.equipamento]}${x.proprio ? " · próprio" : ""}`}
      seta
      aoTocar={() => aoTocar(x)}
    />
  );
  return (
    <>
      <View style={{ marginHorizontal: 16, marginTop: 12 }}>
        <Campo
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar exercício"
          autoCorrect={false}
          accessibilityLabel="Buscar exercício"
        />
      </View>
      <Grupo>
        <Seletor<GrupoMuscular>
          rotulo="Grupo muscular"
          valor={grupo}
          opcoes={GRUPOS.map((g) => ({ valor: g, rotulo: NOMES_GRUPO[g] }))}
          aoMudar={setGrupo}
          permitirNenhum="Todos"
        />
      </Grupo>
      {sugestoes?.length && !busca && !grupo ? (
        <Grupo titulo="Sugestões do mesmo grupo">{sugestoes.slice(0, 8).map(linha)}</Grupo>
      ) : null}
      <Grupo titulo={`${filtrada.length} exercícios`}>
        {filtrada.length ? filtrada.map(linha) : [<Linha key="n" titulo="Nada encontrado" />]}
      </Grupo>
      <View style={{ height: 24 }} />
    </>
  );
}

/** Folha para escolher um exercício (adicionar ou trocar na ficha). */
export function EscolherExercicio({
  visivel,
  titulo,
  lista,
  sugestoes,
  aoFechar,
  aoEscolher,
}: {
  visivel: boolean;
  titulo: string;
  lista: ExercicioDaLista[];
  sugestoes?: ExercicioDaLista[];
  aoFechar: () => void;
  aoEscolher: (x: ExercicioDaLista) => void;
}) {
  const [chave, setChave] = useState(0);
  useEffect(() => {
    if (visivel) setChave((k) => k + 1);
  }, [visivel]);
  return (
    <Folha visivel={visivel} aoFechar={aoFechar} titulo={titulo}>
      <ListaExercicios key={chave} lista={lista} sugestoes={sugestoes} aoTocar={aoEscolher} />
    </Folha>
  );
}

/** Detalhe de um exercício: instruções e dicas (texto próprio do app). */
export function DetalheExercicio({ x }: { x: ExercicioDaLista }) {
  return (
    <>
      <Grupo>
        <Linha titulo="Grupo principal" valor={NOMES_GRUPO[x.grupo]} />
        {x.secundarios.length ? (
          <Linha titulo="Secundários" valor={x.secundarios.map((g) => NOMES_GRUPO[g]).join(", ")} />
        ) : null}
        <Linha titulo="Equipamento" valor={NOMES_EQUIPAMENTO[x.equipamento]} />
        <Linha
          titulo="Tipo"
          valor={x.mecanica === "composto" ? "Composto (várias articulações)" : "Isolado"}
        />
      </Grupo>
      {x.instrucoes ? (
        <Grupo titulo="Como fazer">
          <View style={{ padding: 16 }}>
            <Texto>{x.instrucoes}</Texto>
          </View>
        </Grupo>
      ) : null}
      {x.dicas ? (
        <Grupo titulo="Dicas">
          <View style={{ padding: 16 }}>
            <Texto>{x.dicas}</Texto>
          </View>
        </Grupo>
      ) : null}
    </>
  );
}
