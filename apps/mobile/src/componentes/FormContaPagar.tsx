import { Faixa, Folha, Grupo, Interruptor, Linha, Segmentos } from "@organiza/ui";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { ErroApi } from "../lib/api";
import { NOMES_METODO, type ContaPagar, type Metodo } from "../lib/financas";
import { dataBr, hojeIso, lerData, lerReais, paraCampo } from "../lib/formato";
import { useCadastros } from "../lib/useCadastros";
import { CampoLinha, CampoValor } from "./CampoLinha";
import { Seletor } from "./Seletor";

type Recorrencia = "nenhuma" | "mensal" | "anual";
export type DadosContaPagar = {
  descricao: string;
  favorecido: string | null;
  valorCentavos: number | null;
  vencimento: string;
  categoriaId: string | null;
  recorrencia: Recorrencia;
  parcelas?: number;
  contaId: string | null;
  metodo: Metodo | null;
  escopo: "familia" | "individual";
};

/** Nova conta a pagar ou edição (com "só esta" / "daqui pra frente" nas recorrentes). */
export function FormContaPagar({
  visivel,
  inicial,
  aoFechar,
  aoSalvar,
}: {
  visivel: boolean;
  inicial?: ContaPagar | null;
  aoFechar: () => void;
  aoSalvar: (d: DadosContaPagar, aplicar: "esta" | "futuras") => Promise<void>;
}) {
  const { categorias, contas } = useCadastros();
  const [descricao, setDescricao] = useState("");
  const [favorecido, setFavorecido] = useState("");
  const [valor, setValor] = useState("");
  const [aDefinir, setADefinir] = useState(false);
  const [vencimento, setVencimento] = useState(dataBr(hojeIso()));
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [recorrencia, setRecorrencia] = useState<Recorrencia>("nenhuma");
  const [parcelas, setParcelas] = useState("1");
  const [contaId, setContaId] = useState<string | null>(null);
  const [metodo, setMetodo] = useState<Metodo | null>(null);
  const [individual, setIndividual] = useState(false);
  const [futuras, setFuturas] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const editando = !!inicial;
  const temGrupo =
    editando && (inicial!.recorrencia !== "nenhuma" || (inicial!.parcelaTotal ?? 1) > 1);

  useEffect(() => {
    if (!visivel) return;
    setDescricao(inicial?.descricao ?? "");
    setFavorecido(inicial?.favorecido ?? "");
    setValor(paraCampo(inicial?.valorCentavos));
    setADefinir(editando && inicial?.valorCentavos == null);
    setVencimento(dataBr(inicial?.vencimento ?? hojeIso()));
    setCategoriaId(inicial?.categoriaId ?? null);
    setRecorrencia(inicial?.recorrencia ?? "nenhuma");
    setParcelas("1");
    setContaId(inicial?.contaId ?? null);
    setMetodo(inicial?.metodo ?? null);
    setIndividual(inicial?.escopo === "individual");
    setFuturas(true);
    setErro(null);
  }, [visivel, inicial, editando]);

  async function salvar() {
    const centavos = aDefinir ? null : lerReais(valor);
    const venc = lerData(vencimento);
    if (!descricao.trim()) return setErro("Dê um nome para a conta.");
    if (!aDefinir && (!centavos || centavos <= 0))
      return setErro('Informe o valor ou marque "valor a definir".');
    if (!venc) return setErro("Vencimento inválido. Use dd/mm/aaaa.");
    const n = Math.max(1, Math.min(120, Number(parcelas) || 1));
    setErro(null);
    setSalvando(true);
    try {
      await aoSalvar(
        {
          descricao: descricao.trim(),
          favorecido: favorecido.trim() || null,
          valorCentavos: centavos,
          vencimento: venc,
          categoriaId,
          recorrencia,
          ...(!editando && recorrencia === "nenhuma" && n > 1 ? { parcelas: n } : {}),
          contaId,
          metodo,
          escopo: individual ? "individual" : "familia",
        },
        temGrupo && futuras ? "futuras" : "esta",
      );
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo={editando ? "Editar conta" : "Nova conta a pagar"}
      acaoTitulo={salvando ? "..." : "Salvar"}
      aoAcao={salvar}
      acaoDesativada={salvando}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {!aDefinir ? (
        <CampoValor valor={valor} aoMudar={setValor} />
      ) : (
        <View style={{ height: 12 }} />
      )}
      <Grupo>
        <Linha
          titulo="Valor a definir"
          direita={<Interruptor valor={aDefinir} aoMudar={setADefinir} />}
        />
      </Grupo>
      <Grupo>
        <CampoLinha
          rotulo="Conta"
          value={descricao}
          onChangeText={setDescricao}
          placeholder="Ex.: Aluguel, Internet"
        />
        <CampoLinha
          rotulo="Para quem"
          value={favorecido}
          onChangeText={setFavorecido}
          placeholder="Opcional"
        />
        <CampoLinha
          rotulo="Vencimento"
          value={vencimento}
          onChangeText={setVencimento}
          placeholder="dd/mm/aaaa"
          keyboardType="numbers-and-punctuation"
        />
        <Seletor
          rotulo="Categoria"
          valor={categoriaId}
          aoMudar={setCategoriaId}
          opcoes={categorias
            .filter((c) => c.tipo === "despesa")
            .map((c) => ({ valor: c.id, rotulo: c.nome }))}
          permitirNenhum="Sem categoria"
        />
      </Grupo>
      {!editando ? (
        <>
          <Grupo titulo="Repete?">
            <View style={{ paddingVertical: 10 }}>
              <Segmentos<Recorrencia>
                opcoes={[
                  { valor: "nenhuma", rotulo: "Não" },
                  { valor: "mensal", rotulo: "Todo mês" },
                  { valor: "anual", rotulo: "Todo ano" },
                ]}
                valor={recorrencia}
                aoMudar={setRecorrencia}
              />
            </View>
          </Grupo>
          {recorrencia === "nenhuma" ? (
            <Grupo rodape="Empréstimo ou compra parcelada: informe o total de parcelas; o valor acima é de cada uma.">
              <CampoLinha
                rotulo="Parcelas"
                value={parcelas}
                onChangeText={(t) => setParcelas(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
              />
            </Grupo>
          ) : null}
        </>
      ) : null}
      <Grupo>
        <Seletor
          rotulo="Pagar com"
          valor={contaId}
          aoMudar={setContaId}
          opcoes={contas.map((c) => ({ valor: c.id, rotulo: c.nome }))}
          permitirNenhum="Não informar"
        />
        <Seletor<Metodo>
          rotulo="Forma"
          valor={metodo}
          aoMudar={setMetodo}
          opcoes={(
            ["pix", "boleto", "debito", "credito", "dinheiro", "transferencia"] as Metodo[]
          ).map((m) => ({ valor: m, rotulo: NOMES_METODO[m] }))}
          permitirNenhum="Não informar"
        />
        <Linha
          titulo="Só minha (individual)"
          direita={<Interruptor valor={individual} aoMudar={setIndividual} />}
        />
      </Grupo>
      {temGrupo ? (
        <Grupo
          rodape={
            futuras
              ? "A mudança vale para esta e para as próximas ainda pendentes."
              : "A mudança vale só para esta."
          }
        >
          <Linha
            titulo="Aplicar às próximas"
            direita={<Interruptor valor={futuras} aoMudar={setFuturas} />}
          />
        </Grupo>
      ) : null}
    </Folha>
  );
}
