import Ionicons from "@expo/vector-icons/Ionicons";
import { Botao, Faixa, Folha, Grupo, Linha, useTema } from "@organiza/ui";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { ErroApi } from "../../lib/api";
import { confirmar } from "../../lib/dialogo";
import { rotuloQuantidade, UNIDADES } from "../../lib/mercadoRegras";
import { tarefas, type Item, type Membro, type UnidadeMercado } from "../../lib/tarefas";
import { Seletor } from "../Seletor";
import { Quantidade } from "./Quantidade";

/** Um item do mercado: quantidade, unidade e quem pega. Quem vai aparece primeiro. */
export function FolhaItemMercado({
  fid,
  item,
  podeEditar,
  membros,
  responsaveis,
  aoFechar,
  aoMudar,
}: {
  fid: string;
  item: Item | null;
  podeEditar: boolean;
  membros: Membro[];
  responsaveis: string[];
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const { cor } = useTema();
  const [quantidade, setQuantidade] = useState(1);
  const [unidade, setUnidade] = useState<UnidadeMercado>("un");
  const [quem, setQuem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!item) return;
    setQuantidade(item.quantidade ?? 1);
    setUnidade(item.unidade ?? "un");
    setQuem(item.responsavelId);
    setErro(null);
  }, [item]);

  async function salvar() {
    if (!item) return;
    if (quantidade <= 0) return excluir();
    setSalvando(true);
    try {
      await tarefas.editarItem(fid, item.id, { quantidade, unidade, responsavelId: quem });
      aoMudar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!item) return;
    if (!(await confirmar("Tirar item", `Tirar "${item.texto}" deste mercado?`, "Tirar", true)))
      return;
    try {
      await tarefas.excluirItem(fid, item.id);
      aoMudar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível tirar.");
    }
  }

  const ordem = [
    ...membros.filter((m) => responsaveis.includes(m.id)),
    ...membros.filter((m) => !responsaveis.includes(m.id)),
  ];
  const marca = (sim: boolean) =>
    sim ? <Ionicons name="checkmark" size={20} color={cor.primaria} /> : undefined;

  return (
    <Folha
      visivel={!!item}
      aoFechar={aoFechar}
      titulo={item?.texto ?? ""}
      acaoTitulo={podeEditar ? "OK" : undefined}
      aoAcao={podeEditar ? () => void salvar() : undefined}
      acaoDesativada={salvando}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {podeEditar ? (
        <>
          <Grupo>
            <Linha
              titulo="Quantidade"
              direita={
                <Quantidade
                  valor={quantidade}
                  unidade={unidade}
                  aoMudar={setQuantidade}
                  rotulo={item?.texto ?? ""}
                />
              }
            />
            <Seletor<UnidadeMercado>
              rotulo="Unidade"
              valor={unidade}
              aoMudar={(v) => setUnidade(v ?? "un")}
              opcoes={UNIDADES}
            />
          </Grupo>
          <Grupo titulo="Quem pega">
            {[
              <Linha
                key="ninguem"
                titulo="Qualquer um"
                seta={false}
                direita={marca(quem === null)}
                aoTocar={() => setQuem(null)}
              />,
              ...ordem.map((m) => (
                <Linha
                  key={m.id}
                  titulo={m.nome}
                  subtitulo={responsaveis.includes(m.id) ? "Vai ao mercado" : undefined}
                  seta={false}
                  direita={marca(quem === m.id)}
                  aoTocar={() => setQuem(m.id)}
                />
              )),
            ]}
          </Grupo>
          <View style={{ marginHorizontal: 16, marginTop: 8 }}>
            <Botao titulo="Tirar do mercado" estilo="perigo" aoTocar={() => void excluir()} largo />
          </View>
        </>
      ) : (
        <Grupo rodape="Só quem criou, quem vai ou um administrador muda os itens.">
          <Linha
            titulo="Quantidade"
            valor={rotuloQuantidade(item?.quantidade ?? null, item?.unidade ?? null) || "—"}
          />
          <Linha
            titulo="Quem pega"
            valor={membros.find((m) => m.id === item?.responsavelId)?.nome ?? "Qualquer um"}
          />
        </Grupo>
      )}
    </Folha>
  );
}
