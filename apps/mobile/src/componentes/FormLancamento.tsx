import { Botao, Faixa, Folha, Grupo, Interruptor, Linha, Segmentos, Texto } from "@organiza/ui";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { ErroApi } from "../lib/api";
import { cartaoDaConta, contasParaPagar, lerEscolha } from "../lib/cartaoNaConta";
import { confirmar, vibrar } from "../lib/dialogo";
import {
  NOMES_METODO,
  type Escopo,
  type Lancamento,
  type Metodo,
  type TipoLanc,
} from "../lib/financas";
import { dataBr, hojeIso, lerData, lerReais, paraCampo } from "../lib/formato";
import { useCadastros } from "../lib/useCadastros";
import { CampoData, CampoLinha, CampoValor } from "./CampoLinha";
import { Seletor } from "./Seletor";

export type DadosLancamento = {
  tipo: TipoLanc;
  valorCentavos: number;
  data: string;
  descricao: string | null;
  favorecido: string | null;
  categoriaId: string | null;
  contaId: string | null;
  contaDestinoId: string | null;
  escopo: Escopo;
  metodo: Metodo | null;
  parcelas: number;
};

/**
 * Folha de lançamento: criar, editar ou confirmar sugestão. Tudo editável; um botão "Salvar".
 */
export function FormLancamento({
  visivel,
  titulo,
  inicial,
  aoFechar,
  aoSalvar,
  aoExcluir,
  aoDescartar,
  topo,
  permitirParcelas = true,
}: {
  visivel: boolean;
  titulo: string;
  inicial?: Partial<Lancamento> | null;
  aoFechar: () => void;
  aoSalvar: (d: DadosLancamento) => Promise<void>;
  aoExcluir?: () => Promise<void>;
  aoDescartar?: () => Promise<void>;
  topo?: ReactNode;
  permitirParcelas?: boolean;
}) {
  const { categorias, contas } = useCadastros();
  const [tipo, setTipo] = useState<TipoLanc>("despesa");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(dataBr(hojeIso()));
  const [descricao, setDescricao] = useState("");
  const [favorecido, setFavorecido] = useState("");
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [contaId, setContaId] = useState<string | null>(null);
  const [contaDestinoId, setContaDestinoId] = useState<string | null>(null);
  const [metodo, setMetodo] = useState<Metodo | null>(null);
  const [individual, setIndividual] = useState(false);
  const [parcelas, setParcelas] = useState("1");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!visivel) return;
    setTipo(inicial?.tipo ?? "despesa");
    setValor(paraCampo(inicial?.valorCentavos));
    setData(dataBr(inicial?.data ?? hojeIso()));
    setDescricao(inicial?.descricao ?? "");
    setFavorecido(inicial?.favorecido ?? "");
    setCategoriaId(inicial?.categoriaId ?? null);
    setContaId(inicial?.contaId ?? null);
    setContaDestinoId(inicial?.contaDestinoId ?? null);
    setMetodo(inicial?.metodo ?? null);
    setIndividual(inicial?.escopo === "individual");
    setParcelas("1");
    setErro(null);
  }, [visivel, inicial]);

  const conta = contas.find((c) => c.id === contaId);
  const ehCartao = conta?.tipo === "cartao_credito";
  // Despesa: cartão dentro de uma conta aparece como a própria conta + Débito/Crédito.
  const despesa = tipo === "despesa";
  const escolha = despesa ? lerEscolha(contas, contaId) : { base: contaId, credito: false };
  const cartaoBase = despesa ? cartaoDaConta(contas, escolha.base) : undefined;
  const opcoesConta = (despesa ? contasParaPagar(contas) : contas).map((c) => ({
    valor: c.id,
    rotulo: c.nome,
  }));
  function mudarConta(v: string | null) {
    const cartaoDela = despesa ? cartaoDaConta(contas, v) : undefined;
    setContaId(metodo === "credito" && cartaoDela ? cartaoDela.id : v);
  }

  async function salvar() {
    const centavos = lerReais(valor);
    const dataIso = lerData(data);
    if (!centavos || centavos <= 0) return setErro("Informe o valor.");
    if (!dataIso) return setErro("Data inválida. Use dd/mm/aaaa.");
    if (tipo === "transferencia" && (!contaId || !contaDestinoId))
      return setErro("Escolha as duas contas da transferência.");
    const n = Math.max(1, Math.min(120, Number(parcelas) || 1));
    setErro(null);
    setSalvando(true);
    try {
      await aoSalvar({
        tipo,
        valorCentavos: centavos,
        data: dataIso,
        descricao: descricao.trim() || null,
        favorecido: favorecido.trim() || null,
        categoriaId: tipo === "transferencia" ? null : categoriaId,
        contaId,
        contaDestinoId: tipo === "transferencia" ? contaDestinoId : null,
        escopo: individual ? "individual" : "familia",
        metodo: ehCartao ? "credito" : metodo,
        parcelas: n,
      });
      vibrar("sucesso");
    } catch (e) {
      vibrar("erro");
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!aoExcluir) return;
    if (
      !(await confirmar(
        "Excluir lançamento",
        "Ele some das listas e dos totais. O suporte consegue reativar se precisar.",
        "Excluir",
        true,
      ))
    )
      return;
    setSalvando(true);
    try {
      await aoExcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível excluir.");
    } finally {
      setSalvando(false);
    }
  }

  const corValor = tipo === "receita" ? "#34c759" : undefined;
  const cats = categorias.filter((c) => c.tipo === (tipo === "receita" ? "receita" : "despesa"));

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo={titulo}
      acaoTitulo={salvando ? "..." : "Salvar"}
      aoAcao={salvar}
      acaoDesativada={salvando}
    >
      {topo}
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <View style={{ marginTop: 8 }}>
        <Segmentos<TipoLanc>
          opcoes={[
            { valor: "despesa", rotulo: "Despesa" },
            { valor: "receita", rotulo: "Receita" },
            { valor: "transferencia", rotulo: "Transferência" },
          ]}
          valor={tipo}
          aoMudar={setTipo}
        />
      </View>
      <CampoValor valor={valor} aoMudar={setValor} cor={corValor} />
      <Grupo>
        <CampoLinha
          rotulo="Descrição"
          value={descricao}
          onChangeText={setDescricao}
          placeholder="Ex.: Mercado da semana"
        />
        {tipo !== "transferencia" ? (
          <CampoLinha
            rotulo={tipo === "receita" ? "De quem" : "Onde / para quem"}
            value={favorecido}
            onChangeText={setFavorecido}
            placeholder="Opcional"
          />
        ) : null}
        <CampoData rotulo="Data" valor={data} aoMudar={setData} />
      </Grupo>
      <Grupo>
        {tipo !== "transferencia" ? (
          <Seletor
            rotulo="Categoria"
            valor={categoriaId}
            aoMudar={setCategoriaId}
            opcoes={cats.map((c) => ({ valor: c.id, rotulo: c.nome }))}
            permitirNenhum="Sem categoria"
          />
        ) : null}
        <Seletor
          rotulo={tipo === "transferencia" ? "De" : tipo === "receita" ? "Entrou em" : "Pago com"}
          valor={escolha.base}
          aoMudar={mudarConta}
          opcoes={opcoesConta}
          permitirNenhum="Não informar"
        />
        {cartaoBase ? (
          <View style={{ paddingVertical: 8 }}>
            <Segmentos<"debito" | "credito">
              opcoes={[
                { valor: "debito", rotulo: "Débito" },
                { valor: "credito", rotulo: "Crédito" },
              ]}
              valor={escolha.credito ? "credito" : "debito"}
              aoMudar={(m) => {
                setContaId(m === "credito" ? cartaoBase.id : escolha.base);
                setMetodo(m);
              }}
            />
          </View>
        ) : null}
        {tipo === "transferencia" ? (
          <Seletor
            rotulo="Para"
            valor={contaDestinoId}
            aoMudar={setContaDestinoId}
            opcoes={contas
              .filter((c) => c.id !== contaId)
              .map((c) => ({ valor: c.id, rotulo: c.nome }))}
          />
        ) : null}
        {tipo === "despesa" && !ehCartao ? (
          <Seletor<Metodo>
            rotulo="Forma"
            valor={metodo}
            aoMudar={setMetodo}
            opcoes={(
              ["pix", "debito", "boleto", "dinheiro", "transferencia", "credito"] as Metodo[]
            ).map((m) => ({ valor: m, rotulo: NOMES_METODO[m] }))}
            permitirNenhum="Não informar"
          />
        ) : null}
      </Grupo>
      {tipo !== "transferencia" ? (
        <Grupo
          rodape={
            individual
              ? "Individual: só você e quem o administrador liberar veem."
              : "Da família: todos os membros veem."
          }
        >
          <Linha
            titulo="Só meu (individual)"
            direita={<Interruptor valor={individual} aoMudar={setIndividual} />}
          />
        </Grupo>
      ) : null}
      {permitirParcelas && !inicial?.id && tipo === "despesa" && ehCartao ? (
        <Grupo rodape="O valor acima é de cada parcela. As próximas entram nos meses seguintes.">
          <CampoLinha
            rotulo="Parcelas"
            value={parcelas}
            onChangeText={(t) => setParcelas(t.replace(/\D/g, ""))}
            keyboardType="number-pad"
          />
        </Grupo>
      ) : null}
      {aoDescartar || aoExcluir ? (
        <View style={{ marginHorizontal: 16, marginTop: 24, gap: 10 }}>
          {aoDescartar ? (
            <Botao
              titulo="Descartar"
              estilo="perigo"
              aoTocar={() => void aoDescartar()}
              desativado={salvando}
            />
          ) : null}
          {aoExcluir ? (
            <Botao
              titulo="Excluir lançamento"
              estilo="perigo"
              aoTocar={excluir}
              desativado={salvando}
            />
          ) : null}
        </View>
      ) : null}
      {inicial?.parcelaTotal && inicial.parcelaTotal > 1 ? (
        <Texto variante="nota" cor="suave" style={{ textAlign: "center", marginTop: 12 }}>
          Parcela {inicial.parcelaNumero}/{inicial.parcelaTotal}
        </Texto>
      ) : null}
    </Folha>
  );
}

/** Corpo esperado pela API a partir do formulário. */
export function corpoLancamento(d: DadosLancamento) {
  const { parcelas, ...resto } = d;
  return parcelas > 1 ? { ...resto, parcelas } : resto;
}
