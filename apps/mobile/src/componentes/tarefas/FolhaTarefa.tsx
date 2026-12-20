import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Interruptor,
  Linha,
  Segmentos,
  Texto,
  useTema,
} from "@organiza/ui";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { ErroApi } from "../../lib/api";
import { confirmar } from "../../lib/dialogo";
import { dataBr, hojeIso, lerData } from "../../lib/formato";
import {
  tarefas,
  type DadosTarefa,
  type Prioridade,
  type Repeticao,
  type TarefaDetalhe,
} from "../../lib/tarefas";
import { LEMBRETES, NOMES_PRIORIDADE, rotuloLembrete, rotuloPrazo } from "../../lib/tarefasRegras";
import type { BaseTarefas } from "../../lib/useTarefasBase";
import { CampoData, CampoLinha } from "../CampoLinha";
import { Seletor } from "../Seletor";
import { FormRepeticao } from "./FormRepeticao";
import { Bolinha, primeiroNome } from "./LinhaTarefa";

/** "930" → "09:30"; "14" → "14". Aceita só dígitos e põe os dois pontos. */
export function mascaraHora(t: string): string {
  const d = t.replace(/\D/g, "").slice(0, 4);
  if (d.length <= 2) return d;
  return `${d.slice(0, d.length - 2).padStart(2, "0")}:${d.slice(-2)}`;
}

function lerHora(t: string): string | null | false {
  if (!t.trim()) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return false;
  return `${m[1]!.padStart(2, "0")}:${m[2]}`;
}

/**
 * Detalhe e edição de uma tarefa (ou criação completa, com `id` = "nova"). Checklist,
 * concluir, pular e excluir valem na hora; o resto grava em "Salvar".
 */
export function FolhaTarefa({
  fid,
  id,
  base,
  listaPadrao,
  aoFechar,
  aoMudar,
  aoConcluir,
}: {
  fid: string;
  id: string | null;
  base: BaseTarefas;
  listaPadrao?: string | null;
  aoFechar: () => void;
  aoMudar: () => void;
  /** Concluir/reabrir pela folha (a tela mostra o "Desfazer"). */
  aoConcluir: (t: TarefaDetalhe) => Promise<void>;
}) {
  const { cor } = useTema();
  const nova = id === "nova";
  const [t, setT] = useState<TarefaDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [notas, setNotas] = useState("");
  const [listaId, setListaId] = useState<string | null>(null);
  const [responsaveis, setResponsaveis] = useState<string[]>([]);
  const [prazo, setPrazo] = useState("");
  const [hora, setHora] = useState("");
  const [prioridade, setPrioridade] = useState<Prioridade>("nenhuma");
  const [etiquetas, setEtiquetas] = useState<string[]>([]);
  const [novasEtiquetas, setNovasEtiquetas] = useState<string[]>([]);
  const [etiquetaDigitada, setEtiquetaDigitada] = useState("");
  const [repeticao, setRepeticao] = useState<Repeticao | null>(null);
  const [lembrete, setLembrete] = useState<number | null>(null);
  const [individual, setIndividual] = useState(true);
  const [itensNovos, setItensNovos] = useState<string[]>([]);
  const [itemDigitado, setItemDigitado] = useState("");
  const hoje = hojeIso();

  function preencher(d: TarefaDetalhe | null) {
    setTitulo(d?.titulo ?? "");
    setNotas(d?.notas ?? "");
    setListaId(d ? d.listaId : (listaPadrao ?? null));
    setResponsaveis(d?.responsaveis ?? []);
    setPrazo(d?.prazo ? dataBr(d.prazo) : "");
    setHora(d?.hora ?? "");
    setPrioridade(d?.prioridade ?? "nenhuma");
    setEtiquetas(d?.etiquetas ?? []);
    setNovasEtiquetas([]);
    setEtiquetaDigitada("");
    setRepeticao(d?.repeticao ?? null);
    setLembrete(d?.lembreteMinutos ?? null);
    setIndividual(d ? d.escopo === "individual" : true);
    setItensNovos([]);
    setItemDigitado("");
  }

  async function carregar() {
    if (!id || nova) return;
    try {
      const d = await tarefas.ler(fid, id);
      setT(d);
      return d;
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível abrir a tarefa.");
    }
  }

  useEffect(() => {
    setErro(null);
    setT(null);
    if (!id) return;
    if (nova) preencher(null);
    else void carregar().then((d) => d && preencher(d));
  }, [id]);

  const podeEditar = nova || !!t?.podeEditar;
  const prazoIso = prazo.trim() ? lerData(prazo) : null;

  async function salvar() {
    if (!titulo.trim()) return setErro("Dê um título para a tarefa.");
    if (prazo.trim() && !prazoIso) return setErro("Data inválida. Use dd/mm/aaaa.");
    const h = lerHora(hora);
    if (h === false) return setErro("Hora inválida. Use hh:mm.");
    if (h && !prazoIso) return setErro("Para ter hora, a tarefa precisa de uma data.");
    if (repeticao && !prazoIso) return setErro("Para repetir, a tarefa precisa de uma data.");
    const pendente = etiquetaDigitada.trim() ? [etiquetaDigitada.trim()] : [];
    const d: DadosTarefa = {
      titulo: titulo.trim(),
      notas: notas.trim() || null,
      listaId,
      responsaveis,
      prazo: prazoIso,
      hora: h,
      prioridade,
      etiquetas,
      novasEtiquetas: [...novasEtiquetas, ...pendente],
      repeticao,
      lembreteMinutos: lembrete,
      ...(!listaId && { escopo: individual ? "individual" : "familia" }),
    };
    setErro(null);
    setSalvando(true);
    try {
      if (nova)
        await tarefas.criar(fid, {
          ...d,
          itens: [...itensNovos, ...(itemDigitado.trim() ? [itemDigitado.trim()] : [])],
        });
      else await tarefas.editar(fid, id!, d);
      aoMudar();
      aoFechar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function acao(fn: () => Promise<unknown>, fechar = false) {
    setErro(null);
    try {
      await fn();
      aoMudar();
      if (fechar) aoFechar();
      else await carregar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não deu certo. Tente de novo.");
    }
  }

  async function adicionarItem() {
    const texto = itemDigitado.trim();
    if (!texto) return;
    setItemDigitado("");
    if (nova) setItensNovos((l) => [...l, texto]);
    else await acao(() => tarefas.novoItem(fid, id!, texto));
  }

  const listaAtual = base.listas.find((l) => l.id === listaId);
  const etiquetasEscolhidas = base.etiquetas.filter((e) => etiquetas.includes(e.id));

  return (
    <Folha
      visivel={!!id}
      aoFechar={aoFechar}
      titulo={nova ? "Nova tarefa" : "Tarefa"}
      acaoTitulo={podeEditar ? (salvando ? "..." : "Salvar") : undefined}
      aoAcao={podeEditar ? () => void salvar() : undefined}
      acaoDesativada={salvando}
    >
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {!nova && !t && !erro ? (
        <Carregando />
      ) : (
        <>
          <View style={[estilos.topo, { backgroundColor: cor.superficie }]}>
            {t ? (
              <Bolinha
                feita={t.status !== "aberta"}
                prioridade={t.prioridade}
                aoTocar={() => void aoConcluir(t).then(() => carregar())}
                rotulo={t.status !== "aberta" ? "Reabrir" : "Concluir"}
              />
            ) : null}
            <TextInput
              value={titulo}
              onChangeText={setTitulo}
              editable={podeEditar}
              placeholder="O que precisa ser feito?"
              placeholderTextColor={cor.textoDesativado}
              multiline
              style={[estilos.titulo, { color: cor.texto }]}
              accessibilityLabel="Título"
            />
          </View>
          <Grupo>
            <TextInput
              value={notas}
              onChangeText={setNotas}
              editable={podeEditar}
              placeholder="Notas"
              placeholderTextColor={cor.textoDesativado}
              multiline
              style={[estilos.notas, { color: cor.texto }]}
              accessibilityLabel="Notas"
            />
          </Grupo>

          {t?.tipo === "mercado" ? null : (
            <Grupo titulo="Checklist">
              {(t?.itens ?? []).map((i) => (
                <Linha
                  key={i.id}
                  titulo={i.texto}
                  direita={
                    <View style={estilos.itemAcoes}>
                      {podeEditar ? (
                        <Pressable
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Tirar ${i.texto}`}
                          onPress={() => void acao(() => tarefas.excluirItem(fid, i.id))}
                        >
                          <Ionicons name="close-circle" size={20} color={cor.textoDesativado} />
                        </Pressable>
                      ) : null}
                      <Interruptor
                        valor={i.feito}
                        aoMudar={(feito) =>
                          void acao(() => tarefas.editarItem(fid, i.id, { feito }))
                        }
                      />
                    </View>
                  }
                />
              ))}
              {itensNovos.map((texto, n) => (
                <Linha
                  key={`novo-${n}`}
                  titulo={texto}
                  icone="ellipse-outline"
                  corIcone={cor.bordaForte}
                />
              ))}
              {podeEditar ? (
                <View style={estilos.novoItem}>
                  <Ionicons name="add" size={20} color={cor.primaria} />
                  <TextInput
                    value={itemDigitado}
                    onChangeText={setItemDigitado}
                    onSubmitEditing={() => void adicionarItem()}
                    submitBehavior="submit"
                    placeholder="Adicionar item"
                    placeholderTextColor={cor.textoDesativado}
                    style={[estilos.campoItem, { color: cor.texto }]}
                    accessibilityLabel="Adicionar item ao checklist"
                  />
                </View>
              ) : null}
            </Grupo>
          )}

          {podeEditar ? (
            <>
              <Grupo titulo="Quando">
                <CampoData rotulo="Data" valor={prazo} aoMudar={setPrazo} />
                <CampoLinha
                  rotulo="Hora"
                  value={hora}
                  onChangeText={(x) => setHora(mascaraHora(x))}
                  placeholder="Opcional (hh:mm)"
                  keyboardType="number-pad"
                />
                <Seletor<string>
                  rotulo="Lembrete"
                  valor={lembrete === null ? null : String(lembrete)}
                  aoMudar={(v) => setLembrete(v === null ? null : Number(v))}
                  opcoes={LEMBRETES.map((l) => ({ valor: String(l.valor), rotulo: l.rotulo }))}
                  permitirNenhum="Sem lembrete"
                  vazio="Sem lembrete"
                />
              </Grupo>
              <FormRepeticao valor={repeticao} aoMudar={setRepeticao} prazo={prazoIso} />

              <Grupo titulo="Responsáveis" rodape="Quando um conclui, conclui para todos.">
                {base.membros.map((m) => {
                  const marcado = responsaveis.includes(m.id);
                  return (
                    <Linha
                      key={m.id}
                      titulo={m.nome}
                      aoTocar={() =>
                        setResponsaveis((r) =>
                          marcado ? r.filter((x) => x !== m.id) : [...r, m.id],
                        )
                      }
                      acessibilidade={`${m.nome}${marcado ? ", marcado" : ""}`}
                      seta={false}
                      direita={
                        marcado ? (
                          <Ionicons name="checkmark" size={20} color={cor.primaria} />
                        ) : undefined
                      }
                    />
                  );
                })}
              </Grupo>

              <Grupo titulo="Organizar">
                <Seletor<string>
                  rotulo="Lista"
                  valor={listaId}
                  aoMudar={setListaId}
                  opcoes={base.listas.map((l) => ({
                    valor: l.id,
                    rotulo: l.nome,
                    subtitulo: l.escopo === "individual" ? "Só minha" : "Da família",
                  }))}
                  permitirNenhum="Caixa de entrada"
                  vazio="Caixa de entrada"
                />
                {!listaId ? (
                  <Linha
                    titulo="Só minha (individual)"
                    direita={<Interruptor valor={individual} aoMudar={setIndividual} />}
                  />
                ) : null}
                <View style={{ paddingVertical: 10 }}>
                  <Segmentos<Prioridade>
                    opcoes={(["nenhuma", "baixa", "media", "alta"] as Prioridade[]).map((p) => ({
                      valor: p,
                      rotulo: p === "nenhuma" ? "Sem prioridade" : NOMES_PRIORIDADE[p],
                    }))}
                    valor={prioridade}
                    aoMudar={setPrioridade}
                  />
                </View>
              </Grupo>

              <Grupo titulo="Etiquetas">
                <View style={estilos.fichas}>
                  {base.etiquetas.map((e) => {
                    const ativa = etiquetas.includes(e.id);
                    return (
                      <Pressable
                        key={e.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: ativa }}
                        onPress={() =>
                          setEtiquetas((l) => (ativa ? l.filter((x) => x !== e.id) : [...l, e.id]))
                        }
                        style={[
                          estilos.ficha,
                          { backgroundColor: ativa ? cor.primaria : cor.superficie2 },
                        ]}
                      >
                        <Texto variante="nota" cor={ativa ? "contraste" : "texto"}>
                          #{e.nome}
                        </Texto>
                      </Pressable>
                    );
                  })}
                  {novasEtiquetas.map((n) => (
                    <Pressable
                      key={`n-${n}`}
                      onPress={() => setNovasEtiquetas((l) => l.filter((x) => x !== n))}
                      style={[estilos.ficha, { backgroundColor: cor.primaria }]}
                    >
                      <Texto variante="nota" cor="contraste">
                        #{n}
                      </Texto>
                    </Pressable>
                  ))}
                </View>
                <View style={estilos.novoItem}>
                  <Texto cor="suave">#</Texto>
                  <TextInput
                    value={etiquetaDigitada}
                    onChangeText={(x) => setEtiquetaDigitada(x.replace(/[#\s]/g, ""))}
                    onSubmitEditing={() => {
                      const n = etiquetaDigitada.trim();
                      if (n) setNovasEtiquetas((l) => [...new Set([...l, n])]);
                      setEtiquetaDigitada("");
                    }}
                    submitBehavior="submit"
                    placeholder="Nova etiqueta"
                    placeholderTextColor={cor.textoDesativado}
                    style={[estilos.campoItem, { color: cor.texto }]}
                    accessibilityLabel="Nova etiqueta"
                  />
                </View>
              </Grupo>
            </>
          ) : (
            <Grupo
              titulo="Detalhes"
              rodape="Só quem criou, um responsável ou um administrador muda esta tarefa."
            >
              <Linha
                titulo="Quando"
                valor={t?.prazo ? rotuloPrazo(t.prazo, t.hora, hoje) : "Sem data"}
              />
              <Linha titulo="Lembrete" valor={rotuloLembrete(t?.lembreteMinutos ?? null)} />
              <Linha titulo="Lista" valor={listaAtual?.nome ?? "Caixa de entrada"} />
              <Linha
                titulo="Responsáveis"
                valor={
                  (t?.responsaveis ?? [])
                    .map((r) => primeiroNome(base.membros.find((m) => m.id === r)?.nome))
                    .filter(Boolean)
                    .join(", ") || "Ninguém"
                }
              />
              <Linha titulo="Prioridade" valor={NOMES_PRIORIDADE[t?.prioridade ?? "nenhuma"]} />
              {etiquetasEscolhidas.length ? (
                <Linha
                  titulo="Etiquetas"
                  valor={etiquetasEscolhidas.map((e) => `#${e.nome}`).join(" ")}
                />
              ) : null}
            </Grupo>
          )}

          {t?.repeticao ? (
            <Grupo
              titulo="Rotina"
              rodape={
                t.sequencia
                  ? `Sequência: ${t.sequencia.atual} seguida(s) no prazo · melhor: ${t.sequencia.melhor}`
                  : undefined
              }
            >
              {t.historico.length ? (
                t.historico
                  .slice(0, 10)
                  .map((h) => (
                    <Linha
                      key={h.id}
                      icone={h.status === "concluida" ? "checkmark" : "play-skip-forward"}
                      corIcone={h.status === "concluida" ? "#34c759" : "#8e8e93"}
                      titulo={h.prazo ? dataBr(h.prazo) : "Sem data"}
                      valor={h.status === "concluida" ? "Feita" : "Pulada"}
                    />
                  ))
              ) : (
                <Linha titulo="Ainda não foi feita nenhuma vez" />
              )}
            </Grupo>
          ) : null}

          {t ? (
            <Grupo>
              {t.repeticao && t.status === "aberta" ? (
                <Linha
                  titulo="Pular esta vez"
                  icone="play-skip-forward"
                  corIcone="#8e8e93"
                  aoTocar={() => void acao(() => tarefas.pular(fid, t.id), true)}
                />
              ) : null}
              {t.podeEditar ? (
                <Linha
                  titulo="Excluir tarefa"
                  destrutiva
                  aoTocar={async () => {
                    if (await confirmar("Excluir tarefa?", t.titulo, "Excluir", true))
                      await acao(() => tarefas.excluir(fid, t.id), true);
                  }}
                />
              ) : null}
            </Grupo>
          ) : null}
        </>
      )}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  topo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  titulo: { flex: 1, fontSize: 20, fontWeight: "600", paddingVertical: 4 },
  notas: {
    fontSize: 16,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 12,
    textAlignVertical: "top",
  },
  itemAcoes: { flexDirection: "row", alignItems: "center", gap: 12 },
  novoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 44,
  },
  campoItem: { flex: 1, fontSize: 17, paddingVertical: 10 },
  fichas: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 16, paddingTop: 12 },
  ficha: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
});
