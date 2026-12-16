import { Faixa, Folha, Grupo, Interruptor, Linha, Segmentos } from "@organiza/ui";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { ErroApi } from "../lib/api";
import {
  NOMES_METODO,
  type AoTerminar,
  type Compromisso,
  type Metodo,
  type TipoCompromisso,
} from "../lib/financas";
import { dataBr, hojeIso, lerData, lerReais, paraCampo } from "../lib/formato";
import { useCadastros } from "../lib/useCadastros";
import { CampoLinha, CampoValor } from "./CampoLinha";
import { Seletor } from "./Seletor";

type Periodicidade = "mensal" | "anual";

/** Corpo enviado à API (novo: tudo; edição: só o que pode mudar). */
export type DadosCompromisso = {
  descricao: string;
  favorecido: string | null;
  valorCentavos: number | null;
  categoriaId: string | null;
  contaId: string | null;
  metodo: Metodo | null;
  escopo: "familia" | "individual";
  aoTerminar?: AoTerminar;
  tipo?: TipoCompromisso;
  inicio?: string;
  periodicidade?: Periodicidade;
  parcelas?: number | null;
};

/** Novo compromisso (o que você paga) ou edição dele. */
export function FormCompromisso({
  visivel,
  inicial,
  aoFechar,
  aoSalvar,
}: {
  visivel: boolean;
  inicial?: Compromisso | null;
  aoFechar: () => void;
  aoSalvar: (d: DadosCompromisso) => Promise<void>;
}) {
  const { categorias, contas } = useCadastros();
  const editando = !!inicial;
  const [descricao, setDescricao] = useState("");
  const [favorecido, setFavorecido] = useState("");
  const [valor, setValor] = useState("");
  const [aDefinir, setADefinir] = useState(false);
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoCompromisso>("recorrente");
  const [inicio, setInicio] = useState(dataBr(hojeIso()));
  const [periodicidade, setPeriodicidade] = useState<Periodicidade>("mensal");
  const [parcelas, setParcelas] = useState("12");
  const [comPrazo, setComPrazo] = useState(false);
  const [aoTerminar, setAoTerminar] = useState<AoTerminar>("encerrar");
  const [contaId, setContaId] = useState<string | null>(null);
  const [metodo, setMetodo] = useState<Metodo | null>(null);
  const [individual, setIndividual] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const renova = editando
    ? inicial!.tipo === "recorrente" && inicial!.parcelas !== null
    : tipo === "recorrente" && comPrazo;

  useEffect(() => {
    if (!visivel) return;
    setDescricao(inicial?.descricao ?? "");
    setFavorecido(inicial?.favorecido ?? "");
    setValor(paraCampo(inicial?.valorCentavos));
    setADefinir(editando && inicial?.valorCentavos == null);
    setCategoriaId(inicial?.categoriaId ?? null);
    setTipo(inicial?.tipo ?? "recorrente");
    setInicio(dataBr(hojeIso()));
    setPeriodicidade(inicial?.periodicidade ?? "mensal");
    setParcelas("12");
    setComPrazo(false);
    setAoTerminar(inicial?.aoTerminar ?? "encerrar");
    setContaId(inicial?.contaId ?? null);
    setMetodo(inicial?.metodo ?? null);
    setIndividual(inicial?.escopo === "individual");
    setErro(null);
  }, [visivel, inicial, editando]);

  async function salvar() {
    const centavos = aDefinir ? null : lerReais(valor);
    if (!descricao.trim()) return setErro("Dê um nome para o compromisso.");
    if (!aDefinir && (!centavos || centavos <= 0))
      return setErro('Informe o valor ou marque "valor a definir".');
    const data = lerData(inicio);
    if (!editando && !data) return setErro("Data inválida. Use dd/mm/aaaa.");
    const n = Number(parcelas) || 0;
    if (!editando && tipo === "parcelado" && (n < 2 || n > 120))
      return setErro("Informe de 2 a 120 parcelas.");
    if (!editando && tipo === "recorrente" && comPrazo && (n < 1 || n > 120))
      return setErro("Informe a duração (1 a 120).");
    setErro(null);
    setSalvando(true);
    try {
      const comum = {
        descricao: descricao.trim(),
        favorecido: favorecido.trim() || null,
        valorCentavos: centavos,
        categoriaId,
        contaId,
        metodo,
        escopo: (individual ? "individual" : "familia") as "familia" | "individual",
      };
      await aoSalvar(
        editando
          ? { ...comum, ...(renova ? { aoTerminar } : {}) }
          : {
              ...comum,
              tipo,
              inicio: data!,
              periodicidade: tipo === "parcelado" ? "mensal" : periodicidade,
              parcelas: tipo === "parcelado" ? n : tipo === "recorrente" && comPrazo ? n : null,
              aoTerminar: renova ? aoTerminar : "encerrar",
            },
      );
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const unidade = periodicidade === "anual" ? "anos" : "meses";

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo={editando ? "Editar compromisso" : "Novo compromisso"}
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
      <Grupo
        rodape={
          tipo === "parcelado" && !editando
            ? "O valor é de cada parcela."
            : "Use “valor a definir” quando o valor muda todo mês (luz, água)."
        }
      >
        <Linha
          titulo="Valor a definir"
          direita={<Interruptor valor={aDefinir} aoMudar={setADefinir} />}
        />
      </Grupo>
      <Grupo>
        <CampoLinha
          rotulo="Nome"
          value={descricao}
          onChangeText={setDescricao}
          placeholder="Ex.: Aluguel, Internet, Financiamento"
        />
        <CampoLinha
          rotulo="Para quem"
          value={favorecido}
          onChangeText={setFavorecido}
          placeholder="Opcional"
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
          <Grupo
            titulo="Como se paga"
            rodape={
              tipo === "unico"
                ? undefined
                : "Já começou? Use a data do 1º vencimento de verdade: os anteriores a hoje não entram, e a contagem continua (ex.: parcela 5 de 12)."
            }
          >
            <View style={{ paddingVertical: 10 }}>
              <Segmentos<TipoCompromisso>
                opcoes={[
                  { valor: "unico", rotulo: "Uma vez" },
                  { valor: "parcelado", rotulo: "Parcelado" },
                  { valor: "recorrente", rotulo: "Recorrente" },
                ]}
                valor={tipo}
                aoMudar={setTipo}
              />
            </View>
            {tipo === "recorrente" ? (
              <View style={{ paddingBottom: 10 }}>
                <Segmentos<Periodicidade>
                  opcoes={[
                    { valor: "mensal", rotulo: "Todo mês" },
                    { valor: "anual", rotulo: "Todo ano" },
                  ]}
                  valor={periodicidade}
                  aoMudar={setPeriodicidade}
                />
              </View>
            ) : null}
            <CampoLinha
              rotulo={tipo === "unico" ? "Vencimento" : "1º vencimento"}
              value={inicio}
              onChangeText={setInicio}
              placeholder="dd/mm/aaaa"
              keyboardType="numbers-and-punctuation"
            />
            {tipo === "parcelado" ? (
              <CampoLinha
                rotulo="Parcelas"
                value={parcelas}
                onChangeText={(t) => setParcelas(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
              />
            ) : null}
            {tipo === "recorrente" ? (
              <Linha
                titulo="Tem prazo (contrato)"
                direita={<Interruptor valor={comPrazo} aoMudar={setComPrazo} />}
              />
            ) : null}
            {tipo === "recorrente" && comPrazo ? (
              <CampoLinha
                rotulo={`Duração (${unidade})`}
                value={parcelas}
                onChangeText={(t) => setParcelas(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
              />
            ) : null}
          </Grupo>
        </>
      ) : null}

      {renova ? (
        <Grupo
          titulo="No fim do prazo"
          rodape={
            aoTerminar === "reajustar"
              ? "Renova sozinho com valor a definir. O app avisa perto do fim para você informar o valor novo."
              : aoTerminar === "renovar"
                ? "Renova sozinho com o mesmo valor."
                : "Termina no último vencimento."
          }
        >
          <View style={{ paddingVertical: 10 }}>
            <Segmentos<AoTerminar>
              opcoes={[
                { valor: "encerrar", rotulo: "Encerra" },
                { valor: "renovar", rotulo: "Renova" },
                { valor: "reajustar", rotulo: "Com reajuste" },
              ]}
              valor={aoTerminar}
              aoMudar={setAoTerminar}
            />
          </View>
        </Grupo>
      ) : null}

      <Grupo
        rodape={
          editando
            ? "As mudanças valem para os vencimentos pendentes de hoje em diante."
            : undefined
        }
      >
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
          titulo="Só meu (individual)"
          direita={<Interruptor valor={individual} aoMudar={setIndividual} />}
        />
      </Grupo>
    </Folha>
  );
}
