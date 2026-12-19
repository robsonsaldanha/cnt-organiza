import Ionicons from "@expo/vector-icons/Ionicons";
import { Faixa, Folha, Grupo, Linha, useTema } from "@organiza/ui";
import { useEffect, useState } from "react";
import { ErroApi } from "../../lib/api";
import { dataBr, hojeIso, lerData } from "../../lib/formato";
import { tarefas, type ListaSalva, type Membro } from "../../lib/tarefas";
import { CampoData, CampoLinha } from "../CampoLinha";

/** Começa um mercado: nome, data, quem vai e (opcional) uma lista salva como ponto de partida. */
export function FolhaNovoMercado({
  fid,
  visivel,
  membros,
  listas,
  aoFechar,
  aoCriar,
}: {
  fid: string;
  visivel: boolean;
  membros: Membro[];
  listas: ListaSalva[];
  aoFechar: () => void;
  aoCriar: (id: string) => void;
}) {
  const { cor } = useTema();
  const [titulo, setTitulo] = useState("Mercado");
  const [data, setData] = useState("");
  const [quem, setQuem] = useState<string[]>([]);
  const [listaId, setListaId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!visivel) return;
    setTitulo("Mercado");
    setData(dataBr(hojeIso()));
    setQuem([]);
    setListaId(null);
    setErro(null);
  }, [visivel]);

  async function criar() {
    const prazo = data.trim() ? lerData(data) : null;
    if (data.trim() && !prazo) return setErro("Data inválida. Use dd/mm/aaaa.");
    const lista = listas.find((l) => l.id === listaId);
    setSalvando(true);
    setErro(null);
    try {
      const t = await tarefas.criar(fid, {
        titulo: titulo.trim() || "Mercado",
        tipo: "mercado",
        prazo,
        responsaveis: quem,
        escopo: "familia",
        itens: (lista?.itens ?? []).map((i) => ({
          produtoId: i.produtoId,
          quantidade: i.quantidade,
          unidade: i.unidade,
        })),
      });
      aoCriar(t.id);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível criar.");
    } finally {
      setSalvando(false);
    }
  }

  const marca = (sim: boolean) =>
    sim ? <Ionicons name="checkmark" size={20} color={cor.primaria} /> : undefined;

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo="Novo mercado"
      acaoTitulo="Criar"
      aoAcao={() => void criar()}
      acaoDesativada={salvando}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <CampoLinha rotulo="Nome" value={titulo} onChangeText={setTitulo} />
        <CampoData rotulo="Data" valor={data} aoMudar={setData} />
      </Grupo>
      <Grupo titulo="Quem vai" rodape="Depois dá para dividir os itens entre quem vai.">
        {membros.map((m) => {
          const sim = quem.includes(m.id);
          return (
            <Linha
              key={m.id}
              titulo={m.nome}
              seta={false}
              direita={marca(sim)}
              acessibilidade={`${m.nome}${sim ? ", marcado" : ""}`}
              aoTocar={() => setQuem((q) => (sim ? q.filter((x) => x !== m.id) : [...q, m.id]))}
            />
          );
        })}
      </Grupo>
      <Grupo titulo="Começar com">
        {[
          <Linha
            key="vazia"
            titulo="Lista vazia"
            seta={false}
            direita={marca(listaId === null)}
            aoTocar={() => setListaId(null)}
          />,
          ...listas.map((l) => (
            <Linha
              key={l.id}
              titulo={l.nome}
              subtitulo={`${l.itens.length} ${l.itens.length === 1 ? "item" : "itens"}`}
              seta={false}
              direita={marca(listaId === l.id)}
              aoTocar={() => setListaId(l.id)}
            />
          )),
        ]}
      </Grupo>
    </Folha>
  );
}
