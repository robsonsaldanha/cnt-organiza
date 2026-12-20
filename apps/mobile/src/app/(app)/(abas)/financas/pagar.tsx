import { SeletorFinancas } from "../../../../componentes/SeletorFinancas";
import {
  Botao,
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Linha,
  Selo,
  Tela,
  Texto,
  Vazio,
  useTema,
} from "@organiza/ui";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { BotaoMais } from "../../../../componentes/BotaoMais";
import { CampoData, CampoValor } from "../../../../componentes/CampoLinha";
import { FolhaCompromisso } from "../../../../componentes/FolhaCompromisso";
import { FormCompromisso } from "../../../../componentes/FormCompromisso";
import { FormContaPagar } from "../../../../componentes/FormContaPagar";
import { Seletor } from "../../../../componentes/Seletor";
import { SeletorMes } from "../../../../componentes/SeletorMes";
import { api, ErroApi } from "../../../../lib/api";
import { confirmar, vibrar } from "../../../../lib/dialogo";
import { financas, NOMES_METODO, type ContaPagar, type Metodo } from "../../../../lib/financas";
import {
  dataBr,
  diaCurto,
  hojeIso,
  lerData,
  lerReais,
  mesAtual,
  paraCampo,
  reais,
} from "../../../../lib/formato";
import { useCadastros } from "../../../../lib/useCadastros";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

export default function Pagar() {
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const [mes, setMes] = useState(mesAtual());
  const [nova, setNova] = useState(false);
  const [editando, setEditando] = useState<ContaPagar | null>(null);
  const [pagando, setPagando] = useState<ContaPagar | null>(null);
  const [compromissoAberto, setCompromissoAberto] = useState<string | null>(null);
  const { dados, erro, carregando, recarregando, recarregar } = useDados(async () => {
    const [doMes, atrasadas, compromissos] = await Promise.all([
      financas.contasPagar(fid, mes),
      financas.atrasadas(fid),
      financas.compromissos(fid),
    ]);
    return { doMes, atrasadas, compromissos };
  }, [fid, mes]);

  const hoje = hojeIso();
  const pendentes = (dados?.doMes ?? [])
    .filter((c) => c.status === "pendente" && c.vencimento >= hoje)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const pagas = (dados?.doMes ?? []).filter((c) => c.status === "paga");
  const atrasadas = dados?.atrasadas ?? [];
  const totalPendente = pendentes.reduce((s, c) => s + (c.valorCentavos ?? 0), 0);
  const ativos = (dados?.compromissos ?? []).filter((c) => c.status === "ativo");
  const semValorNovo = ativos.filter((c) => c.precisaValor);

  function linha(c: ContaPagar, atrasada = false) {
    const extra =
      c.parcelaTotal && c.parcelaTotal > 1
        ? ` · ${c.parcelaNumero}/${c.parcelaTotal}`
        : c.recorrencia !== "nenhuma"
          ? " · recorrente"
          : "";
    return (
      <Linha
        key={c.id}
        icone={
          c.status === "paga"
            ? "checkmark-circle"
            : atrasada
              ? "alert-circle"
              : c.cartaoId
                ? "card"
                : "calendar"
        }
        corIcone={c.status === "paga" ? "#34c759" : atrasada ? "#ff3b30" : "#ff9500"}
        titulo={c.descricao}
        subtitulo={`${atrasada ? "venceu" : "vence"} ${diaCurto(c.vencimento)}${extra}${c.favorecido ? ` · ${c.favorecido}` : ""}`}
        valor={reais(c.valorCentavos)}
        corValor={atrasada ? cor.perigo : c.valorCentavos == null ? cor.alerta : undefined}
        aoTocar={
          c.status === "pendente"
            ? () => setPagando(c)
            : c.cartaoId
              ? undefined // fatura paga: o pagamento está nos lançamentos
              : () => setEditando(c)
        }
      />
    );
  }

  return (
    <Tela
      titulo="A pagar"
      acao={<BotaoMais aoTocar={() => setNova(true)} rotulo="Novo compromisso" />}
      recarregando={recarregando}
      aoRecarregar={recarregar}
    >
      <SeletorFinancas atual="pagar" />
      <SeletorMes mes={mes} aoMudar={setMes} />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {carregando && !dados ? (
        <Carregando />
      ) : (
        <>
          {semValorNovo.map((c) => (
            <Grupo key={c.id}>
              <Linha
                icone="alert-circle"
                corIcone="#ff9500"
                titulo={`${c.descricao} renovou`}
                subtitulo="Toque para informar o valor novo"
                aoTocar={() => setCompromissoAberto(c.id)}
              />
            </Grupo>
          ))}
          <Grupo>
            <Linha
              icone="repeat"
              corIcone="#007aff"
              titulo="Compromissos"
              subtitulo="O que você paga: aluguel, internet, parcelas"
              valor={ativos.length ? String(ativos.length) : undefined}
              aoTocar={() => router.push("/compromissos")}
            />
            <Linha
              icone="add-circle"
              corIcone="#007aff"
              titulo="Novo compromisso"
              aoTocar={() => setNova(true)}
            />
          </Grupo>
          {atrasadas.length > 0 ? (
            <Grupo
              titulo="Atrasadas"
              rodape="Pague ou descarte as que não fazem mais sentido."
              recuoSeparador={58}
            >
              {atrasadas.map((c) => linha(c, true))}
            </Grupo>
          ) : null}
          {pendentes.length === 0 && pagas.length === 0 && atrasadas.length === 0 ? (
            <Vazio
              icone="calendar-outline"
              titulo="Nenhum vencimento neste mês"
              texto="Toque em + para cadastrar um compromisso: aluguel, internet, parcelas de empréstimo..."
            />
          ) : (
            <>
              <Grupo titulo={`Pendentes · ${reais(totalPendente)}`} recuoSeparador={58}>
                {pendentes.length
                  ? pendentes.map((c) => linha(c))
                  : [<Linha key="nada" titulo="Tudo pago neste mês" />]}
              </Grupo>
              {pagas.length > 0 ? (
                <Grupo titulo="Pagas" recuoSeparador={58}>
                  {pagas.map((c) => linha(c))}
                </Grupo>
              ) : null}
            </>
          )}
        </>
      )}

      <FormCompromisso
        visivel={nova}
        aoFechar={() => setNova(false)}
        aoSalvar={async (d) => {
          await api(`${financas.base(fid)}/compromissos`, { corpo: d });
          setNova(false);
          void recarregar();
        }}
      />
      <FolhaCompromisso
        fid={fid}
        id={compromissoAberto}
        aoFechar={() => setCompromissoAberto(null)}
        aoMudar={() => void recarregar()}
      />
      <FormContaPagar
        visivel={!!editando}
        inicial={editando}
        aoFechar={() => setEditando(null)}
        aoSalvar={async (d, aplicar) => {
          const { parcelas: _p, recorrencia: _r, ...corpo } = d;
          void _p;
          void _r;
          await api(`${financas.base(fid)}/contas-pagar/${editando!.id}?aplicar=${aplicar}`, {
            metodo: "PATCH",
            corpo,
          });
          setEditando(null);
          void recarregar();
        }}
      />
      <FolhaPagar
        conta={pagando}
        fid={fid}
        aoFechar={() => setPagando(null)}
        aoEditar={() => {
          setEditando(pagando);
          setPagando(null);
        }}
        aoVerCompromisso={(id) => {
          setPagando(null);
          setCompromissoAberto(id);
        }}
        aoConcluir={() => {
          setPagando(null);
          void recarregar();
        }}
      />
    </Tela>
  );
}

function FolhaPagar({
  conta,
  fid,
  aoFechar,
  aoEditar,
  aoVerCompromisso,
  aoConcluir,
}: {
  conta: ContaPagar | null;
  fid: string;
  aoFechar: () => void;
  aoEditar: () => void;
  aoVerCompromisso: (id: string) => void;
  aoConcluir: () => void;
}) {
  const { contas } = useCadastros();
  const fatura = !!conta?.cartaoId;
  const [valor, setValor] = useState("");
  const [data, setData] = useState(dataBr(hojeIso()));
  const [contaId, setContaId] = useState<string | null>(null);
  const [metodo, setMetodo] = useState<Metodo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!conta) return;
    setValor(paraCampo(conta.valorCentavos));
    setData(dataBr(hojeIso()));
    setContaId(conta.contaId);
    setMetodo(conta.metodo);
    setErro(null);
  }, [conta]);

  async function pagar() {
    const centavos = lerReais(valor);
    const d = lerData(data);
    if (!centavos || centavos <= 0) return setErro("Informe quanto foi pago.");
    if (!d) return setErro("Data inválida.");
    if (fatura && !contaId) return setErro("Escolha a conta de onde sai o pagamento.");
    setOcupado(true);
    try {
      await api(`${financas.base(fid)}/contas-pagar/${conta!.id}/pagar`, {
        corpo: { valorCentavos: centavos, data: d, contaId, ...(fatura ? {} : { metodo }) },
      });
      vibrar("sucesso");
      aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível registrar o pagamento.");
    } finally {
      setOcupado(false);
    }
  }

  async function descartar() {
    if (
      !(await confirmar(
        "Descartar vencimento",
        `"${conta!.descricao}" deste dia sai da lista de pendentes sem gerar lançamento.`,
        "Descartar",
        true,
      ))
    )
      return;
    setOcupado(true);
    try {
      await api(`${financas.base(fid)}/contas-pagar/${conta!.id}/descartar`, { metodo: "POST" });
      aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível descartar.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Folha
      visivel={!!conta}
      aoFechar={aoFechar}
      titulo={conta?.descricao ?? ""}
      acaoTitulo={fatura ? undefined : "Editar"}
      aoAcao={fatura ? undefined : aoEditar}
      acaoDesativada={ocupado}
      rodape={<Botao titulo="Pagar" aoTocar={pagar} carregando={ocupado} desativado={ocupado} />}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {conta ? (
        <View style={{ alignItems: "center", marginTop: 8, gap: 6 }}>
          <Texto cor="suave">Vence em {dataBr(conta.vencimento)}</Texto>
          {conta.valorCentavos == null ? <Selo texto="valor a definir" tom="alerta" /> : null}
        </View>
      ) : null}
      <CampoValor valor={valor} aoMudar={setValor} />
      <Grupo
        rodape={
          fatura
            ? "O valor sai da conta escolhida (ela pode ficar negativa até o salário entrar). Não conta como gasto novo: as compras do cartão já contaram. A fatura muda sozinha com as compras."
            : "Pagar gera o lançamento automaticamente, com a categoria da conta."
        }
      >
        <CampoData rotulo="Pago em" valor={data} aoMudar={setData} />
        <Seletor
          rotulo={fatura ? "Sai da conta" : "Pago com"}
          valor={contaId}
          aoMudar={setContaId}
          opcoes={contas
            .filter((c) => !fatura || c.tipo !== "cartao_credito")
            .map((c) => ({ valor: c.id, rotulo: c.nome }))}
          permitirNenhum={fatura ? undefined : "Não informar"}
        />
        {fatura ? null : (
          <Seletor<Metodo>
            rotulo="Forma"
            valor={metodo}
            aoMudar={setMetodo}
            opcoes={(
              ["pix", "boleto", "debito", "credito", "dinheiro", "transferencia"] as Metodo[]
            ).map((m) => ({ valor: m, rotulo: NOMES_METODO[m] }))}
            permitirNenhum="Não informar"
          />
        )}
      </Grupo>
      <View style={{ marginHorizontal: 16, marginTop: 24, gap: 10 }}>
        {conta?.compromissoId ? (
          <Botao
            titulo="Ver compromisso"
            estilo="tingido"
            aoTocar={() => aoVerCompromisso(conta.compromissoId!)}
            desativado={ocupado}
          />
        ) : null}
        {fatura ? null : (
          <Botao titulo="Descartar" estilo="perigo" aoTocar={descartar} desativado={ocupado} />
        )}
      </View>
    </Folha>
  );
}
