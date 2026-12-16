import { SeletorFinancas } from "../../../../componentes/SeletorFinancas";
import { Carregando, Faixa, Grupo, Linha, Segmentos, Tela, Vazio, useTema } from "@organiza/ui";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { BotaoMais } from "../../../../componentes/BotaoMais";
import { corpoLancamento, FormLancamento } from "../../../../componentes/FormLancamento";
import { SeletorMes } from "../../../../componentes/SeletorMes";
import { api } from "../../../../lib/api";
import { financas, type ContaPagar, type Lancamento } from "../../../../lib/financas";
import { diaCurto, hojeIso, mesAtual, reais } from "../../../../lib/formato";
import { juntarPorDia } from "../../../../lib/previstos";
import { useCadastros } from "../../../../lib/useCadastros";
import { useSessao } from "../../../../lib/sessao";
import { useDados } from "../../../../lib/useDados";

type Filtro = "todos" | "familia" | "individual";

export default function Lancamentos() {
  const { familia } = useSessao();
  const { cor } = useTema();
  const { categorias, contas } = useCadastros();
  const fid = familia?.id ?? "";
  const [mes, setMes] = useState(mesAtual());
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [editando, setEditando] = useState<Lancamento | null>(null);
  const [novo, setNovo] = useState(false);
  const { dados, erro, carregando, recarregando, recarregar } = useDados(async () => {
    const [lancamentos, vencimentos] = await Promise.all([
      financas.lancamentos(fid, mes),
      financas.contasPagar(fid, mes),
    ]);
    return { lancamentos, vencimentos };
  }, [fid, mes]);

  // Previstos = vencimentos pendentes do mês: aparecem em cinza e não entram em total nenhum.
  const porDia = useMemo(
    () => juntarPorDia(dados?.lancamentos ?? [], dados?.vencimentos ?? [], filtro),
    [dados, filtro],
  );
  const hoje = hojeIso();

  const nomeCategoria = (id: string | null) => categorias.find((c) => c.id === id)?.nome;
  const nomeConta = (id: string | null | undefined) => contas.find((c) => c.id === id)?.nome;

  function linha(l: Lancamento) {
    const sinal = l.tipo === "receita" ? "+" : l.tipo === "despesa" ? "−" : "";
    const titulo =
      l.descricao ||
      l.favorecido ||
      nomeCategoria(l.categoriaId) ||
      (l.tipo === "transferencia" ? "Transferência" : "Lançamento");
    const partes = [
      l.tipo === "transferencia"
        ? `${nomeConta(l.contaId) ?? "?"} → ${nomeConta(l.contaDestinoId) ?? "?"}`
        : nomeCategoria(l.categoriaId),
      l.tipo !== "transferencia" ? nomeConta(l.contaId) : null,
      l.parcelaTotal && l.parcelaTotal > 1 ? `${l.parcelaNumero}/${l.parcelaTotal}` : null,
      l.escopo === "individual" ? "individual" : null,
    ].filter(Boolean);
    return (
      <Linha
        key={l.id}
        icone={
          l.tipo === "receita"
            ? "arrow-down"
            : l.tipo === "transferencia"
              ? "swap-horizontal"
              : "arrow-up"
        }
        corIcone={
          l.tipo === "receita" ? "#34c759" : l.tipo === "transferencia" ? "#8e8e93" : "#ff9500"
        }
        titulo={titulo}
        subtitulo={partes.join(" · ")}
        valor={`${sinal} ${reais(l.valorCentavos)}`}
        corValor={l.tipo === "receita" ? cor.sucesso : cor.texto}
        aoTocar={() => setEditando(l)}
        seta={false}
      />
    );
  }

  function previsto(v: ContaPagar) {
    const atrasado = v.vencimento < hoje;
    const partes = [
      atrasado ? "atrasado" : "previsto",
      nomeCategoria(v.categoriaId),
      v.parcelaTotal && v.parcelaTotal > 1 ? `${v.parcelaNumero}/${v.parcelaTotal}` : null,
      v.escopo === "individual" ? "individual" : null,
    ].filter(Boolean);
    return (
      <Linha
        key={`p-${v.id}`}
        icone="time-outline"
        corIcone={atrasado ? "#ff3b30" : "#c7c7cc"}
        titulo={v.descricao}
        subtitulo={partes.join(" · ")}
        valor={v.valorCentavos == null ? "a definir" : `− ${reais(v.valorCentavos)}`}
        corValor={atrasado ? cor.perigo : cor.textoDesativado}
        aoTocar={() => router.push("/financas/pagar")}
        seta={false}
      />
    );
  }

  return (
    <Tela
      titulo="Lançamentos"
      acao={<BotaoMais aoTocar={() => setNovo(true)} rotulo="Novo lançamento" />}
      recarregando={recarregando}
      aoRecarregar={recarregar}
    >
      <SeletorFinancas atual="lancamentos" />
      <SeletorMes mes={mes} aoMudar={setMes} />
      <Segmentos<Filtro>
        opcoes={[
          { valor: "todos", rotulo: "Todos" },
          { valor: "familia", rotulo: "Família" },
          { valor: "individual", rotulo: "Individuais" },
        ]}
        valor={filtro}
        aoMudar={setFiltro}
      />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {carregando && !dados ? (
        <Carregando />
      ) : porDia.length === 0 ? (
        <Vazio
          icone="receipt-outline"
          titulo="Nada lançado"
          texto="Toque em + para registrar um gasto ou receita."
        />
      ) : (
        porDia.map(([dia, itens]) => (
          <Grupo key={dia} titulo={diaCurto(dia)} recuoSeparador={58}>
            {itens.map((i) => (i.tipo === "lancamento" ? linha(i.l) : previsto(i.v)))}
          </Grupo>
        ))
      )}

      <FormLancamento
        visivel={novo}
        titulo="Novo lançamento"
        aoFechar={() => setNovo(false)}
        aoSalvar={async (d) => {
          await api(`${financas.base(fid)}/lancamentos`, {
            corpo: { ...corpoLancamento(d), origem: "manual" },
          });
          setNovo(false);
          void recarregar();
        }}
      />
      <FormLancamento
        visivel={!!editando}
        titulo="Editar lançamento"
        inicial={editando}
        permitirParcelas={false}
        aoFechar={() => setEditando(null)}
        aoSalvar={async (d) => {
          const { parcelas: _p, ...corpo } = d;
          void _p;
          await api(`${financas.base(fid)}/lancamentos/${editando!.id}`, {
            metodo: "PATCH",
            corpo,
          });
          setEditando(null);
          void recarregar();
        }}
        aoExcluir={async () => {
          await api(`${financas.base(fid)}/lancamentos/${editando!.id}`, { metodo: "DELETE" });
          setEditando(null);
          void recarregar();
        }}
      />
    </Tela>
  );
}
