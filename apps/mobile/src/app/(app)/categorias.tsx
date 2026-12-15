import {
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Linha,
  Segmentos,
  Texto,
  Tela,
  Botao,
} from "@organiza/ui";
import { Stack } from "expo-router/stack";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { CampoLinha } from "../../componentes/CampoLinha";
import { api, ErroApi } from "../../lib/api";
import { confirmar } from "../../lib/dialogo";
import { financas, type Categoria } from "../../lib/financas";
import { recarregarCadastros } from "../../lib/useCadastros";
import { useSessao } from "../../lib/sessao";
import { useDados } from "../../lib/useDados";

export default function Categorias() {
  const { familia } = useSessao();
  const fid = familia?.id ?? "";
  const [editando, setEditando] = useState<Categoria | "nova" | null>(null);
  const { dados, erro, carregando, recarregar } = useDados(() => financas.categorias(fid), [fid]);
  const grupos = (["despesa", "receita"] as const).map((t) => ({
    t,
    itens: (dados ?? []).filter((c) => c.tipo === t),
  }));

  return (
    <>
      <Stack.Screen
        options={{
          title: "Categorias",
          headerRight: () => (
            <Pressable onPress={() => setEditando("nova")} hitSlop={10} accessibilityRole="button">
              <Texto variante="destaque" cor="primaria">
                Adicionar
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !dados ? (
          <Carregando />
        ) : (
          grupos.map(({ t, itens }) => (
            <Grupo key={t} titulo={t === "despesa" ? "Despesas" : "Receitas"}>
              {itens.map((c) => (
                <Linha key={c.id} titulo={c.nome} aoTocar={() => setEditando(c)} />
              ))}
            </Grupo>
          ))
        )}
      </Tela>
      <FormCategoria
        fid={fid}
        categoria={editando === "nova" ? null : editando}
        visivel={editando !== null}
        aoFechar={() => setEditando(null)}
        aoConcluir={async () => {
          setEditando(null);
          await recarregar();
          await recarregarCadastros(fid);
        }}
      />
    </>
  );
}

function FormCategoria({
  fid,
  categoria,
  visivel,
  aoFechar,
  aoConcluir,
}: {
  fid: string;
  categoria: Categoria | null;
  visivel: boolean;
  aoFechar: () => void;
  aoConcluir: () => Promise<void>;
}) {
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<"despesa" | "receita">("despesa");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!visivel) return;
    setNome(categoria?.nome ?? "");
    setTipo(categoria?.tipo ?? "despesa");
    setErro(null);
  }, [visivel, categoria]);

  async function salvar() {
    if (!nome.trim()) return setErro("Dê um nome.");
    setOcupado(true);
    try {
      if (categoria)
        await api(`${financas.base(fid)}/categorias/${categoria.id}`, {
          metodo: "PATCH",
          corpo: { nome: nome.trim() },
        });
      else await api(`${financas.base(fid)}/categorias`, { corpo: { nome: nome.trim(), tipo } });
      await aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setOcupado(false);
    }
  }

  async function excluir() {
    if (
      !categoria ||
      !(await confirmar(
        "Excluir categoria",
        `"${categoria.nome}" some da lista. Lançamentos antigos continuam com ela.`,
        "Excluir",
        true,
      ))
    )
      return;
    setOcupado(true);
    try {
      await api(`${financas.base(fid)}/categorias/${categoria.id}`, { metodo: "DELETE" });
      await aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível excluir.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo={categoria ? "Editar categoria" : "Nova categoria"}
      acaoTitulo={ocupado ? "..." : "Salvar"}
      aoAcao={salvar}
      acaoDesativada={ocupado}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {!categoria ? (
        <View style={{ marginTop: 12 }}>
          <Segmentos
            opcoes={[
              { valor: "despesa", rotulo: "Despesa" },
              { valor: "receita", rotulo: "Receita" },
            ]}
            valor={tipo}
            aoMudar={setTipo}
          />
        </View>
      ) : null}
      <Grupo>
        <CampoLinha rotulo="Nome" value={nome} onChangeText={setNome} placeholder="Ex.: Pets" />
      </Grupo>
      {categoria ? (
        <View style={{ margin: 16, marginTop: 24 }}>
          <Botao titulo="Excluir" estilo="perigo" aoTocar={excluir} desativado={ocupado} />
        </View>
      ) : null}
    </Folha>
  );
}
