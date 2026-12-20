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
import { dataBr, hojeIso, lerData, lerReais, paraCampo, reais } from "../lib/formato";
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
  /** "total": o valor digitado é o da compra, dividido nas parcelas. */
  valorE: "total" | "parcela";
  /** Compra antiga: a parcela que cai na data (as anteriores já foram pagas). */
  parcelaInicial: number;
};

/** Igual à API: centavos que sobram vão na 1ª parcela. */
export function valoresDasParcelas(valor: number, n: number, total: boolean): number[] {
  if (!total) return Array.from({ length: n }, () => valor);
  const base = Math.floor(valor / n);
  return Array.from({ length: n }, (_, i) => (i === 0 ? valor - base * (n - 1) : base));
}

/** "3× R$ 33,33 (1ª R$ 33,34) = R$ 100,00" */
export function resumoParcelas(valor: number, n: number, total: boolean): string {
  const v = valoresDasParcelas(valor, n, total);
  const soma = v.reduce((a, b) => a + b, 0);
  const resto = v[0] !== v[1] ? ` (1ª ${reais(v[0])})` : "";
  return `${n}× ${reais(v[n - 1])}${resto} = ${reais(soma)}`;
}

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
  const [valorE, setValorE] = useState<"total" | "parcela">("total");
  const [antiga, setAntiga] = useState(false);
  const [parcelaInicial, setParcelaInicial] = useState("2");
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
    setValorE("total");
    setAntiga(false);
    setParcelaInicial("2");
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
    const inicialN = antiga && n > 1 ? Number(parcelaInicial) || 1 : 1;
    if (inicialN > n) return setErro("A parcela atual passa do número de parcelas.");
    if (n > 1 && valorE === "total" && centavos < n)
      return setErro("Valor pequeno demais para essas parcelas.");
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
        valorE,
        parcelaInicial: inicialN,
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
  const nParcelas = Math.max(1, Math.min(120, Number(parcelas) || 1));
  const centavosDigitados = lerReais(valor) ?? 0;
  const rodapeParcelas =
    nParcelas <= 1
      ? "1 parcela = à vista. Cada compra entra na fatura pelo dia de fechamento do cartão."
      : [
          centavosDigitados >= nParcelas
            ? resumoParcelas(centavosDigitados, nParcelas, valorE === "total")
            : null,
          antiga
            ? `A data acima é a da parcela ${Number(parcelaInicial) || 1}; as anteriores não entram (já foram pagas).`
            : "Uma parcela por mês, cada uma na fatura do seu mês.",
        ]
          .filter(Boolean)
          .join("\n");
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
        <Grupo rodape={rodapeParcelas}>
          <CampoLinha
            rotulo="Parcelas"
            value={parcelas}
            onChangeText={(t) => setParcelas(t.replace(/\D/g, "").slice(0, 3))}
            keyboardType="number-pad"
            placeholder="1 = à vista"
          />
          {nParcelas > 1 ? (
            <>
              <View style={{ paddingVertical: 8 }}>
                <Segmentos<"total" | "parcela">
                  opcoes={[
                    { valor: "total", rotulo: "Valor total" },
                    { valor: "parcela", rotulo: "Valor da parcela" },
                  ]}
                  valor={valorE}
                  aoMudar={setValorE}
                />
              </View>
              <Linha
                titulo="Compra antiga (já pagando)"
                direita={<Interruptor valor={antiga} aoMudar={setAntiga} />}
              />
              {antiga ? (
                <CampoLinha
                  rotulo="Parcela desta data"
                  value={parcelaInicial}
                  onChangeText={(t) => setParcelaInicial(t.replace(/\D/g, "").slice(0, 3))}
                  keyboardType="number-pad"
                />
              ) : null}
            </>
          ) : null}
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
  const { parcelas, valorE, parcelaInicial, ...resto } = d;
  if (parcelas <= 1) return resto;
  return { ...resto, parcelas, valorE, ...(parcelaInicial > 1 && { parcelaInicial }) };
}
