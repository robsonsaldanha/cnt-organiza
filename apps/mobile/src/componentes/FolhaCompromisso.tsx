import { Botao, Carregando, Faixa, Folha, Grupo, Linha, Selo, Texto } from "@organiza/ui";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { api, ErroApi } from "../lib/api";
import { confirmar } from "../lib/dialogo";
import {
  financas,
  NOMES_METODO,
  type Compromisso,
  type CompromissoDetalhe,
  type ContaPagar,
} from "../lib/financas";
import { dataBr, hojeIso, lerReais, reais } from "../lib/formato";
import { CampoValor } from "./CampoLinha";
import { FormContaPagar } from "./FormContaPagar";
import { FormCompromisso, type DadosCompromisso } from "./FormCompromisso";

const mesAno = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Uma linha que explica o prazo do compromisso. */
export function descreverPrazo(c: Compromisso): string {
  if (c.tipo === "unico") return `Uma vez · vence ${dataBr(c.inicioCiclo)}`;
  if (c.tipo === "parcelado")
    return `Parcelado em ${c.parcelas}× · última em ${mesAno(c.fimCiclo ?? c.inicioCiclo)}`;
  const freq = c.periodicidade === "anual" ? "Todo ano" : "Todo mês";
  if (c.parcelas === null) return `${freq}, sem prazo`;
  const fim = mesAno(c.fimCiclo ?? c.inicioCiclo);
  const unidade = c.periodicidade === "anual" ? "anos" : "meses";
  const depois =
    c.aoTerminar === "encerrar"
      ? `termina em ${fim}`
      : c.aoTerminar === "renovar"
        ? `renova depois de ${fim}`
        : `renova com reajuste depois de ${fim}`;
  return `${freq} por ${c.parcelas} ${unidade} · ${depois}`;
}

/** Detalhe do compromisso: prazo, valor novo, histórico, editar, encerrar, excluir. */
export function FolhaCompromisso({
  fid,
  id,
  aoFechar,
  aoMudar,
}: {
  fid: string;
  id: string | null;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const [c, setC] = useState<CompromissoDetalhe | null>(null);
  const [editando, setEditando] = useState(false);
  const [vencimento, setVencimento] = useState<ContaPagar | null>(null);
  const [valorNovo, setValorNovo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function carregar() {
    if (!id) return;
    try {
      setC(await financas.compromisso(fid, id));
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível abrir.");
    }
  }
  useEffect(() => {
    setC(null);
    setErro(null);
    setValorNovo("");
    void carregar();
  }, [id, fid]);

  async function acao(fazer: () => Promise<unknown>, fechar = false) {
    setOcupado(true);
    setErro(null);
    try {
      await fazer();
      aoMudar();
      if (fechar) aoFechar();
      else await carregar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível concluir.");
    } finally {
      setOcupado(false);
    }
  }

  const url = `${financas.base(fid)}/compromissos/${id}`;
  const pagas = c?.vencimentos.filter((v) => v.status === "paga").length ?? 0;
  const pendentes = c?.vencimentos.filter((v) => v.status === "pendente") ?? [];

  return (
    <>
      <Folha
        visivel={!!id && !editando && !vencimento}
        aoFechar={aoFechar}
        titulo={c?.descricao ?? ""}
        acaoTitulo={c ? "Editar" : undefined}
        aoAcao={() => setEditando(true)}
        acaoDesativada={ocupado}
      >
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {!c ? (
          <Carregando />
        ) : (
          <>
            <View style={{ alignItems: "center", marginTop: 8, gap: 6 }}>
              <Texto variante="titulo1">{reais(c.valorCentavos)}</Texto>
              <Texto cor="suave">{descreverPrazo(c)}</Texto>
              {c.status === "encerrado" ? <Selo texto="encerrado" tom="neutro" /> : null}
            </View>
            {c.precisaValor && c.status === "ativo" ? (
              <>
                <Faixa
                  texto={`Renovou em ${dataBr(c.inicioCiclo)}. Informe o valor novo de cada vencimento.`}
                  tom="alerta"
                />
                <CampoValor valor={valorNovo} aoMudar={setValorNovo} />
                <Botao
                  titulo="Salvar valor novo"
                  carregando={ocupado}
                  aoTocar={() => {
                    const v = lerReais(valorNovo);
                    if (!v || v <= 0) return setErro("Informe o valor novo.");
                    void acao(() => api(`${url}/valor`, { corpo: { valorCentavos: v } }));
                  }}
                />
              </>
            ) : null}
            <Grupo>
              {c.tipo !== "unico" && c.parcelas ? (
                <Linha
                  titulo={c.tipo === "parcelado" ? "Parcelas pagas" : `Período ${c.ciclo}`}
                  valor={
                    c.tipo === "parcelado"
                      ? `${pagas} de ${c.parcelas}`
                      : `${dataBr(c.inicioCiclo)} a ${dataBr(c.fimCiclo)}`
                  }
                />
              ) : null}
              {pendentes.length === 0 ? <Linha titulo="Próximo vencimento" valor="—" /> : null}
              {c.metodo ? <Linha titulo="Forma" valor={NOMES_METODO[c.metodo]} /> : null}
              {c.favorecido ? <Linha titulo="Para quem" valor={c.favorecido} /> : null}
            </Grupo>
            {pendentes.length ? (
              <Grupo
                titulo="Próximos vencimentos"
                rodape="Toque em um vencimento para mudar a data ou o valor, só dele ou dele e dos próximos."
              >
                {pendentes.slice(0, 12).map((v) => (
                  <Linha
                    key={v.id}
                    icone={v.vencimento < hojeIso() ? "alert-circle" : "calendar"}
                    corIcone={v.vencimento < hojeIso() ? "#ff3b30" : "#ff9500"}
                    titulo={dataBr(v.vencimento)}
                    subtitulo={
                      v.parcelaTotal && v.parcelaTotal > 1
                        ? `Parcela ${v.parcelaNumero} de ${v.parcelaTotal}`
                        : undefined
                    }
                    valor={reais(v.valorCentavos)}
                    aoTocar={() => setVencimento(v)}
                  />
                ))}
              </Grupo>
            ) : null}
            {c.historico.length ? (
              <Grupo titulo="Histórico de valores">
                {c.historico.map((h, i) => (
                  <Linha
                    key={i}
                    titulo={`Desde ${dataBr(h.desde)}`}
                    valor={reais(h.valorCentavos)}
                  />
                ))}
              </Grupo>
            ) : null}
            <View style={{ gap: 10, marginTop: 8 }}>
              {c.status === "ativo" ? (
                <Botao
                  titulo="Encerrar"
                  estilo="tingido"
                  desativado={ocupado}
                  aoTocar={async () => {
                    if (
                      await confirmar(
                        "Encerrar compromisso",
                        "Para de criar vencimentos. Os pendentes de hoje em diante são descartados; os já pagos ficam.",
                        "Encerrar",
                        true,
                      )
                    )
                      void acao(() => api(`${url}/encerrar`, { metodo: "POST" }));
                  }}
                />
              ) : null}
              <Botao
                titulo="Excluir"
                estilo="perigo"
                desativado={ocupado}
                aoTocar={async () => {
                  if (
                    await confirmar(
                      "Excluir compromisso",
                      "Sai da lista e os vencimentos pendentes de hoje em diante são descartados. Os pagamentos já feitos continuam nos lançamentos.",
                      "Excluir",
                      true,
                    )
                  )
                    void acao(() => api(url, { metodo: "DELETE" }), true);
                }}
              />
            </View>
            <View style={{ height: 8 }} />
          </>
        )}
      </Folha>
      <FormContaPagar
        visivel={!!vencimento}
        inicial={vencimento}
        aoFechar={() => setVencimento(null)}
        aoSalvar={async (d, aplicar) => {
          const { parcelas: _p, recorrencia: _r, ...corpo } = d;
          void _p;
          void _r;
          await api(`${financas.base(fid)}/contas-pagar/${vencimento!.id}?aplicar=${aplicar}`, {
            metodo: "PATCH",
            corpo,
          });
          setVencimento(null);
          aoMudar();
          await carregar();
        }}
      />
      <FormCompromisso
        visivel={editando}
        inicial={c}
        aoFechar={() => setEditando(false)}
        aoSalvar={async (d: DadosCompromisso) => {
          await api(url, { metodo: "PATCH", corpo: d });
          setEditando(false);
          aoMudar();
          await carregar();
        }}
      />
    </>
  );
}
