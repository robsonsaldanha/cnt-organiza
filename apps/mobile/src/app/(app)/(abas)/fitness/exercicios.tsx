import {
  EQUIPAMENTOS,
  GRUPOS,
  NOMES_EQUIPAMENTO,
  NOMES_GRUPO,
  type Equipamento,
  type Grupo as GrupoMuscular,
} from "@organiza/shared/src/fitness/listas";
import { Faixa, Folha, Grupo, Linha, Segmentos, Tela, Texto } from "@organiza/ui";
import { Stack } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { CampoLinha } from "../../../../componentes/CampoLinha";
import {
  DetalheExercicio,
  ListaExercicios,
} from "../../../../componentes/fitness/EscolherExercicio";
import { Seletor } from "../../../../componentes/Seletor";
import { ErroApi } from "../../../../lib/api";
import { confirmar } from "../../../../lib/dialogo";
import { fit, type ExercicioProprio } from "../../../../lib/fitness";
import { useSessao } from "../../../../lib/sessao";
import { bibliotecaCompleta, type ExercicioDaLista } from "../../../../lib/treino";
import { useDados } from "../../../../lib/useDados";

export default function Biblioteca() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const { dados, erro, recarregar } = useDados(() => fit.listar(fid, "exercicio"), [fid]);
  const lista = useMemo(() => bibliotecaCompleta(dados ?? []), [dados]);
  const [aberto, setAberto] = useState<ExercicioDaLista | null>(null);
  const [editando, setEditando] = useState<{
    id: string | null;
    dados: ExercicioProprio | null;
  } | null>(null);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Exercícios",
          headerRight: () => (
            <Pressable onPress={() => setEditando({ id: null, dados: null })} hitSlop={10}>
              <Texto variante="destaque" cor="primaria">
                Criar
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <ListaExercicios lista={lista} aoTocar={setAberto} />
      </Tela>
      <Folha visivel={!!aberto} aoFechar={() => setAberto(null)} titulo={aberto?.nome ?? ""}>
        {aberto ? (
          <>
            <DetalheExercicio x={aberto} />
            {aberto.proprio ? (
              <Grupo>
                <Linha
                  titulo="Editar"
                  aoTocar={() => {
                    const r = dados?.find((d) => d.id === aberto.id);
                    setAberto(null);
                    if (r) setEditando({ id: r.id, dados: r.dados });
                  }}
                />
                <Linha
                  titulo="Excluir"
                  destrutiva
                  aoTocar={async () => {
                    if (
                      !(await confirmar(
                        "Excluir exercício?",
                        "Fichas que já usam continuam com o nome salvo.",
                        "Excluir",
                        true,
                      ))
                    )
                      return;
                    await fit.excluir(fid, "exercicio", aberto.id);
                    setAberto(null);
                    void recarregar();
                  }}
                />
              </Grupo>
            ) : (
              <Texto variante="legenda" cor="suave" style={{ margin: 20 }}>
                Texto do CNT Organiza. Na dúvida sobre a execução, peça orientação a um educador
                físico.
              </Texto>
            )}
          </>
        ) : null}
      </Folha>
      <FormExercicio
        estado={editando}
        aoFechar={() => setEditando(null)}
        aoSalvar={async (id, d) => {
          if (id) await fit.salvar(fid, "exercicio", id, d);
          else await fit.criar(fid, "exercicio", d);
          setEditando(null);
          void recarregar();
        }}
      />
    </>
  );
}

function FormExercicio({
  estado,
  aoFechar,
  aoSalvar,
}: {
  estado: { id: string | null; dados: ExercicioProprio | null } | null;
  aoFechar: () => void;
  aoSalvar: (id: string | null, d: ExercicioProprio) => Promise<void>;
}) {
  const [nome, setNome] = useState("");
  const [grupo, setGrupo] = useState<GrupoMuscular | null>("peito");
  const [equip, setEquip] = useState<Equipamento | null>("halter");
  const [mecanica, setMecanica] = useState<"composto" | "isolado">("isolado");
  const [instrucoes, setInstrucoes] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    if (!estado) return;
    setNome(estado.dados?.nome ?? "");
    setGrupo(estado.dados?.grupo ?? "peito");
    setEquip(estado.dados?.equipamento ?? "halter");
    setMecanica(estado.dados?.mecanica ?? "isolado");
    setInstrucoes(estado.dados?.instrucoes ?? "");
    setErro(null);
  }, [estado]);

  async function salvar() {
    if (!estado) return;
    if (!nome.trim() || !grupo || !equip) return setErro("Preencha nome, grupo e equipamento.");
    try {
      await aoSalvar(estado.id, {
        nome: nome.trim(),
        grupo,
        secundarios: estado.dados?.secundarios ?? [],
        equipamento: equip,
        mecanica,
        instrucoes: instrucoes.trim() || null,
        dicas: estado.dados?.dicas ?? null,
      });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    }
  }

  return (
    <Folha
      visivel={!!estado}
      aoFechar={aoFechar}
      titulo={estado?.id ? "Editar exercício" : "Novo exercício"}
      acaoTitulo="Salvar"
      aoAcao={() => void salvar()}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <CampoLinha rotulo="Nome" value={nome} onChangeText={setNome} maxLength={80} />
        <Seletor<GrupoMuscular>
          rotulo="Grupo muscular"
          valor={grupo}
          opcoes={GRUPOS.map((g) => ({ valor: g, rotulo: NOMES_GRUPO[g] }))}
          aoMudar={setGrupo}
        />
        <Seletor<Equipamento>
          rotulo="Equipamento"
          valor={equip}
          opcoes={EQUIPAMENTOS.map((g) => ({ valor: g, rotulo: NOMES_EQUIPAMENTO[g] }))}
          aoMudar={setEquip}
        />
      </Grupo>
      <View style={{ marginTop: 16 }}>
        <Segmentos<"composto" | "isolado">
          opcoes={[
            { valor: "composto", rotulo: "Composto" },
            { valor: "isolado", rotulo: "Isolado" },
          ]}
          valor={mecanica}
          aoMudar={setMecanica}
        />
      </View>
      <Grupo titulo="Como fazer (opcional)">
        <CampoLinha
          rotulo="Instruções"
          value={instrucoes}
          onChangeText={setInstrucoes}
          multiline
          maxLength={2000}
        />
      </Grupo>
    </Folha>
  );
}
