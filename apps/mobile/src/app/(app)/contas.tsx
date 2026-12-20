import {
  Botao,
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Interruptor,
  Linha,
  Texto,
  Tela,
  useTema,
} from "@organiza/ui";
import { Stack } from "expo-router/stack";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { CampoLinha, CampoValor } from "../../componentes/CampoLinha";
import { Seletor } from "../../componentes/Seletor";
import { api, ErroApi } from "../../lib/api";
import { cartaoDaConta } from "../../lib/cartaoNaConta";
import { confirmar } from "../../lib/dialogo";
import {
  CORES_BANCO,
  financas,
  NOMES_BANCO,
  NOMES_TIPO_CONTA,
  type Banco,
  type Conta,
  type TipoConta,
} from "../../lib/financas";
import { hojeIso, lerReais, mascaraCentavos, paraCampo, reais, somarMes } from "../../lib/formato";

/** Próxima data com o dia de vencimento (hoje ou depois); dia 31 vira o último do mês. */
function proximoVencimento(dia: number): string {
  const [a, m, d] = hojeIso().split("-").map(Number) as [number, number, number];
  let ano = a;
  let mes = m;
  const ultimo = (y: number, mm: number) => new Date(Date.UTC(y, mm, 0)).getUTCDate();
  if (d > Math.min(dia, ultimo(ano, mes))) [ano, mes] = mes === 12 ? [ano + 1, 1] : [ano, mes + 1];
  const dd = Math.min(dia, ultimo(ano, mes));
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

const RODAPE_FATURA =
  "Aqui vai só o valor de antes deste app (o que o app do banco mostra hoje); não conta como gasto. Compras lançadas no cartão somam na fatura do mês certo: o total aparece embaixo do mês e em A pagar.";

const ABREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2027-01" → "Jan/2027" */
function rotuloMes(mes: string): string {
  const nome = ABREV[Number(mes.slice(5, 7)) - 1]!;
  return `${nome[0]!.toUpperCase()}${nome.slice(1)}/${mes.slice(0, 4)}`;
}

/** Meses mostrados: os 12 a partir da próxima fatura, mais os que já têm valor. */
function mesesDaLista(dia: number, previstas: Record<string, string>): string[] {
  const primeiro = proximoVencimento(dia || 10).slice(0, 7);
  const meses = new Set(Array.from({ length: 12 }, (_, i) => somarMes(primeiro, i)));
  for (const [m, v] of Object.entries(previstas)) if (v.trim()) meses.add(m);
  return [...meses].sort();
}

/** Valores do cartão em campos (a antiga "fatura em aberto" entra no mês dela). */
function previstasDoCartao(k: Conta | undefined | null): Record<string, string> {
  const r: Record<string, number> = {};
  for (const p of k?.faturasPrevistas ?? []) r[p.mes] = (r[p.mes] ?? 0) + p.valorCentavos;
  if (k?.faturaInicialCentavos && k.faturaInicialVencimento) {
    const m = k.faturaInicialVencimento.slice(0, 7);
    r[m] = (r[m] ?? 0) + k.faturaInicialCentavos;
  }
  return Object.fromEntries(Object.entries(r).map(([m, v]) => [m, paraCampo(v)]));
}

import { recarregarCadastros } from "../../lib/useCadastros";
import { useSessao } from "../../lib/sessao";
import { useDados } from "../../lib/useDados";

type Membro = { id: string; nome: string };

export default function Contas() {
  const { familia } = useSessao();
  const { cor } = useTema();
  const fid = familia?.id ?? "";
  const [editando, setEditando] = useState<Conta | "nova" | null>(null);
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => financas.contas(fid),
    [fid],
  );

  const todas = dados ?? [];
  const contas = todas.filter((c) => c.tipo !== "cartao_credito");
  // Cartão dentro de uma conta aparece embaixo dela; o resto fica em "Cartões de crédito".
  const cartoes = todas.filter(
    (c) =>
      c.tipo === "cartao_credito" &&
      !(c.contaVinculadaId && contas.some((x) => x.id === c.contaVinculadaId)),
  );
  const usoCartao = (c: Conta) =>
    c.limiteCentavos
      ? `Usado no mês ${reais(c.usadoNoMesCentavos ?? 0)} de ${reais(c.limiteCentavos)}`
      : `Usado no mês ${reais(c.usadoNoMesCentavos ?? 0)}`;
  const atualizar = async () => {
    setEditando(null);
    await recarregar();
    await recarregarCadastros(fid);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: "Contas e cartões",
          headerRight: () => (
            <Pressable onPress={() => setEditando("nova")} hitSlop={10} accessibilityRole="button">
              <Texto variante="destaque" cor="primaria">
                Adicionar
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela semTopo recarregando={recarregando} aoRecarregar={recarregar}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando && !dados ? (
          <Carregando />
        ) : (
          <>
            <Grupo
              titulo="Contas"
              rodape="Saldo = saldo inicial + lançamentos confirmados."
              recuoSeparador={58}
            >
              {contas.length ? (
                contas.flatMap((c) => {
                  const cartaoDela = todas.filter(
                    (k) => k.tipo === "cartao_credito" && k.contaVinculadaId === c.id,
                  );
                  return [
                    <Linha
                      key={c.id}
                      icone="wallet"
                      corIcone={CORES_BANCO[c.banco]}
                      titulo={c.nome}
                      subtitulo={`${NOMES_TIPO_CONTA[c.tipo]}${c.conjunta ? " · conjunta" : ""}${cartaoDela.length ? " · com cartão" : ""}`}
                      valor={reais(c.saldoCentavos)}
                      corValor={(c.saldoCentavos ?? 0) < 0 ? cor.perigo : undefined}
                      aoTocar={() => setEditando(c)}
                    />,
                    ...cartaoDela.map((k) => (
                      <Linha
                        key={k.id}
                        icone="card"
                        corIcone={CORES_BANCO[k.banco]}
                        titulo={`↳ ${k.nome}`}
                        subtitulo={`Crédito · ${usoCartao(k)}`}
                        aoTocar={k.parcial ? undefined : () => setEditando(k)}
                      />
                    )),
                  ];
                })
              ) : (
                <Linha
                  titulo="Nenhuma conta ainda"
                  icone="add-circle"
                  corIcone="#34c759"
                  aoTocar={() => setEditando("nova")}
                />
              )}
            </Grupo>
            <Grupo
              titulo="Cartões de crédito"
              rodape="Cartões avulsos (sem conta). Cartão de uma conta corrente aparece embaixo dela. Compra no cartão conta como gasto no mês da compra e entra na fatura pelo dia que fecha; cada fatura aparece em A pagar."
              recuoSeparador={58}
            >
              {cartoes.length ? (
                cartoes.map((c) => (
                  <Linha
                    key={c.id}
                    icone="card"
                    corIcone={CORES_BANCO[c.banco]}
                    titulo={c.nome}
                    subtitulo={usoCartao(c)}
                    aoTocar={c.parcial ? undefined : () => setEditando(c)}
                  />
                ))
              ) : (
                <Linha titulo="Nenhum cartão" />
              )}
            </Grupo>
          </>
        )}
      </Tela>
      <FormConta
        fid={fid}
        conta={editando === "nova" ? null : editando}
        todas={todas}
        visivel={editando !== null}
        aoFechar={() => setEditando(null)}
        aoConcluir={atualizar}
      />
    </>
  );
}

function FormConta({
  fid,
  conta,
  todas,
  visivel,
  aoFechar,
  aoConcluir,
}: {
  fid: string;
  conta: Conta | null;
  todas: Conta[];
  visivel: boolean;
  aoFechar: () => void;
  aoConcluir: () => Promise<void>;
}) {
  const { ehAdmin } = useSessao();
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoConta>("corrente");
  const [banco, setBanco] = useState<Banco>("nubank");
  const [saldo, setSaldo] = useState("");
  const [conjunta, setConjunta] = useState(false);
  const [limite, setLimite] = useState("");
  const [fechamento, setFechamento] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [previstas, setPrevistas] = useState<Record<string, string>>({});
  const [repasses, setRepasses] = useState<Record<string, string>>({});
  const [membros, setMembros] = useState<Membro[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cartao = tipo === "cartao_credito";
  // Cartão de crédito avulso: em que conta ele fica (opcional).
  const [vinculada, setVinculada] = useState<string | null>(null);
  // Conta corrente/poupança: cartão de crédito dela.
  const [temCartao, setTemCartao] = useState(false);
  const cartaoAtual = conta ? cartaoDaConta(todas, conta.id) : undefined;
  const podeTerCartao = tipo === "corrente" || tipo === "poupanca";

  useEffect(() => {
    if (!visivel) return;
    setNome(conta?.nome ?? "");
    setTipo(conta?.tipo ?? "corrente");
    setBanco(conta?.banco ?? "nubank");
    setSaldo(conta ? paraCampo(conta.saldoInicialCentavos) : "");
    setConjunta(conta?.conjunta ?? false);
    setLimite(paraCampo(conta?.limiteCentavos ?? null));
    setFechamento(conta?.diaFechamento ? String(conta.diaFechamento) : "");
    setVencimento(conta?.diaVencimento ? String(conta.diaVencimento) : "");
    setVinculada(conta?.contaVinculadaId ?? null);
    setPrevistas(conta?.tipo === "cartao_credito" ? previstasDoCartao(conta) : {});
    const k = conta ? cartaoDaConta(todas, conta.id) : undefined;
    setTemCartao(!!k);
    if (k) {
      setLimite(paraCampo(k.limiteCentavos ?? null));
      setFechamento(k.diaFechamento ? String(k.diaFechamento) : "");
      setVencimento(k.diaVencimento ? String(k.diaVencimento) : "");
      setPrevistas(previstasDoCartao(k));
    }
    setRepasses(
      Object.fromEntries(
        (conta?.repasses ?? []).map((r) => [r.membroId, paraCampo(r.limiteCentavos)]),
      ),
    );
    setErro(null);
    void api<Membro[]>(`/api/familias/${fid}/membros`)
      .then(setMembros)
      .catch(() => setMembros([]));
  }, [visivel, conta, fid, todas]);

  async function salvar() {
    if (!nome.trim()) return setErro("Dê um nome (ex.: Nubank Robson).");
    if ((cartao || temCartao) && !Number(vencimento))
      return setErro("Informe o dia que a fatura vence.");
    const listaPrevistas = Object.entries(previstas)
      .map(([mes, v]) => ({ mes, valorCentavos: lerReais(v) ?? 0 }))
      .filter((p) => p.valorCentavos > 0);
    const dadosCartao = {
      limiteCentavos: lerReais(limite),
      diaFechamento: Number(fechamento) || null,
      diaVencimento: Number(vencimento) || null,
      // A lista por mês substitui a antiga "fatura em aberto".
      faturaInicialCentavos: null,
      faturaInicialVencimento: null,
    };
    const corpo = {
      nome: nome.trim(),
      ...(conta ? {} : { tipo }),
      banco,
      conjunta,
      saldoInicialCentavos: cartao ? 0 : (lerReais(saldo) ?? 0),
      ...(cartao ? { ...dadosCartao, contaVinculadaId: vinculada } : {}),
    };
    setOcupado(true);
    setErro(null);
    try {
      const salva = conta
        ? await api<Conta>(`${financas.base(fid)}/contas/${conta.id}`, { metodo: "PATCH", corpo })
        : await api<Conta>(`${financas.base(fid)}/contas`, { corpo });
      let cartaoId: string | null = cartao ? (salva?.id ?? null) : null;
      if (!cartao && podeTerCartao && salva?.id) {
        if (temCartao && cartaoAtual) {
          cartaoId = cartaoAtual.id;
          await api(`${financas.base(fid)}/contas/${cartaoAtual.id}`, {
            metodo: "PATCH",
            corpo: dadosCartao,
          });
        } else if (temCartao) {
          const novo = await api<Conta>(`${financas.base(fid)}/contas`, {
            corpo: {
              nome: `${nome.trim()} crédito`,
              tipo: "cartao_credito",
              banco,
              conjunta,
              donoMembroId: salva.donoMembroId,
              ...dadosCartao,
              contaVinculadaId: salva.id,
            },
          });
          cartaoId = novo?.id ?? null;
        } else if (cartaoAtual) {
          // Desligar não apaga o cartão: ele vira avulso, com o histórico intacto.
          await api(`${financas.base(fid)}/contas/${cartaoAtual.id}`, {
            metodo: "PATCH",
            corpo: { contaVinculadaId: null },
          });
        }
      }
      if (cartaoId)
        await api(`${financas.base(fid)}/contas/${cartaoId}/faturas-previstas`, {
          metodo: "PUT",
          corpo: listaPrevistas,
        });
      const lista = Object.entries(repasses)
        .filter(([, v]) => v.trim())
        .map(([membroId, v]) => ({ membroId, limiteCentavos: lerReais(v) ?? 0 }));
      if (cartao && salva?.id && (lista.length || (conta?.repasses.length ?? 0) > 0)) {
        await api(`${financas.base(fid)}/contas/${salva.id}/repasses`, {
          metodo: "PUT",
          corpo: lista,
        });
      }
      await aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setOcupado(false);
    }
  }

  async function excluir() {
    if (
      !conta ||
      !(await confirmar(
        "Excluir conta",
        `"${conta.nome}" some das listas. Os lançamentos antigos continuam.`,
        "Excluir",
        true,
      ))
    )
      return;
    setOcupado(true);
    try {
      await api(`${financas.base(fid)}/contas/${conta.id}`, { metodo: "DELETE" });
      await aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível excluir.");
    } finally {
      setOcupado(false);
    }
  }

  // Total de cada fatura no servidor (previsto + compras no app), para não parecer divergente.
  const doCartao = conta?.tipo === "cartao_credito" ? conta : cartaoAtual;
  const totais = new Map((doCartao?.faturas ?? []).map((f) => [f.mes, f]));
  const detalheFatura = (m: string) => {
    const f = totais.get(m);
    if (!f) return undefined;
    if (f.status === "paga") return `Paga: ${reais(f.valorCentavos)}`;
    const previsto = doCartao?.faturasPrevistas?.find((p) => p.mes === m)?.valorCentavos ?? 0;
    return f.valorCentavos !== previsto ? `Total da fatura: ${reais(f.valorCentavos)}` : undefined;
  };
  const camposPrevistas = (
    <Grupo titulo="Faturas já previstas" rodape={RODAPE_FATURA}>
      {mesesDaLista(Number(vencimento), previstas).map((m) => (
        <CampoLinha
          key={m}
          rotulo={rotuloMes(m)}
          detalhe={detalheFatura(m)}
          value={previstas[m] ?? ""}
          onChangeText={(t) => setPrevistas((p) => ({ ...p, [m]: mascaraCentavos(t) }))}
          keyboardType="number-pad"
          placeholder="R$ 0,00"
        />
      ))}
    </Grupo>
  );

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo={conta ? "Editar" : "Nova conta ou cartão"}
      acaoTitulo={ocupado ? "..." : "Salvar"}
      aoAcao={salvar}
      acaoDesativada={ocupado}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <CampoLinha
          rotulo="Nome"
          value={nome}
          onChangeText={setNome}
          placeholder="Ex.: Nubank Robson"
        />
        <Seletor<TipoConta>
          rotulo="Tipo"
          valor={tipo}
          aoMudar={(v) => v && setTipo(v)}
          opcoes={(Object.keys(NOMES_TIPO_CONTA) as TipoConta[]).map((t) => ({
            valor: t,
            rotulo: NOMES_TIPO_CONTA[t],
          }))}
        />
        <Seletor<Banco>
          rotulo="Banco"
          valor={banco}
          aoMudar={(v) => v && setBanco(v)}
          opcoes={(Object.keys(NOMES_BANCO) as Banco[]).map((b) => ({
            valor: b,
            rotulo: NOMES_BANCO[b],
          }))}
        />
        {ehAdmin ? (
          <Linha
            titulo="Conjunta (todos usam)"
            direita={<Interruptor valor={conjunta} aoMudar={setConjunta} />}
          />
        ) : null}
      </Grupo>
      {!cartao ? (
        <>
          <Texto variante="nota" cor="suave" style={{ marginHorizontal: 32, marginTop: 20 }}>
            SALDO INICIAL
          </Texto>
          <CampoValor valor={saldo} aoMudar={setSaldo} permitirNegativo />
          {podeTerCartao ? (
            <Grupo
              rodape={
                temCartao
                  ? "Ao lançar um gasto nesta conta você escolhe Débito ou Crédito. Repasse e nome do cartão: toque nele na lista."
                  : "Ligue se esta conta também tem cartão de crédito (ex.: Nubank, Inter, C6)."
              }
            >
              <Linha
                titulo="Tem cartão de crédito"
                direita={<Interruptor valor={temCartao} aoMudar={setTemCartao} />}
              />
              {temCartao ? (
                <>
                  <CampoLinha
                    rotulo="Limite (R$)"
                    value={limite}
                    onChangeText={(t) => setLimite(mascaraCentavos(t))}
                    keyboardType="number-pad"
                    placeholder="Opcional"
                  />
                  <CampoLinha
                    rotulo="Dia que fecha"
                    value={fechamento}
                    onChangeText={(t) => setFechamento(t.replace(/\D/g, "").slice(0, 2))}
                    keyboardType="number-pad"
                    placeholder="Ex.: 3"
                  />
                  <CampoLinha
                    rotulo="Dia que vence"
                    value={vencimento}
                    onChangeText={(t) => setVencimento(t.replace(/\D/g, "").slice(0, 2))}
                    keyboardType="number-pad"
                    placeholder="Ex.: 10"
                  />
                </>
              ) : null}
            </Grupo>
          ) : null}
          {podeTerCartao && temCartao ? camposPrevistas : null}
        </>
      ) : (
        <>
          <Grupo titulo="Cartão">
            <Seletor
              rotulo="Fica na conta"
              valor={vinculada}
              aoMudar={setVinculada}
              opcoes={todas
                .filter((c) => c.tipo === "corrente" || c.tipo === "poupanca")
                .map((c) => ({ valor: c.id, rotulo: c.nome }))}
              permitirNenhum="Cartão avulso"
            />
            <CampoLinha
              rotulo="Limite (R$)"
              value={limite}
              onChangeText={(t) => setLimite(mascaraCentavos(t))}
              keyboardType="number-pad"
              placeholder="Opcional"
            />
            <CampoLinha
              rotulo="Dia que fecha"
              value={fechamento}
              onChangeText={(t) => setFechamento(t.replace(/\D/g, "").slice(0, 2))}
              keyboardType="number-pad"
              placeholder="Ex.: 3"
            />
            <CampoLinha
              rotulo="Dia que vence"
              value={vencimento}
              onChangeText={(t) => setVencimento(t.replace(/\D/g, "").slice(0, 2))}
              keyboardType="number-pad"
              placeholder="Ex.: 10"
            />
          </Grupo>
          {camposPrevistas}
          {membros.length > 1 ? (
            <Grupo
              titulo="Repassar para"
              rodape="Quem recebe o cartão usa até o limite por mês. Estourar gera alerta para a pessoa e para o administrador, sem bloquear."
            >
              {membros.map((m) => (
                <CampoLinha
                  key={m.id}
                  rotulo={m.nome.split(" ")[0] ?? m.nome}
                  value={repasses[m.id] ?? ""}
                  onChangeText={(t) => setRepasses((r) => ({ ...r, [m.id]: mascaraCentavos(t) }))}
                  keyboardType="number-pad"
                  placeholder="Limite R$"
                />
              ))}
            </Grupo>
          ) : null}
        </>
      )}
      {conta ? (
        <View style={{ margin: 16, marginTop: 24 }}>
          <Botao titulo="Excluir" estilo="perigo" aoTocar={excluir} desativado={ocupado} />
        </View>
      ) : null}
    </Folha>
  );
}
