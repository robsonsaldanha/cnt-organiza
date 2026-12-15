import {
  Botao,
  Campo,
  Carregando,
  Faixa,
  Folha,
  Grupo,
  Linha,
  Segmentos,
  Selo,
  Tela,
  Texto,
  useTema,
} from "@organiza/ui";
import { Stack } from "expo-router/stack";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SenhaTemporaria } from "../../../componentes/SenhaTemporaria";
import { Seletor } from "../../../componentes/Seletor";
import { api, ErroApi } from "../../../lib/api";
import { avisar, confirmar } from "../../../lib/dialogo";
import { useSessao } from "../../../lib/sessao";
import { useDados } from "../../../lib/useDados";

type MembroDev = {
  id: string;
  usuarioId: string;
  nome: string;
  email: string;
  papel: string;
  senhaTemporaria?: boolean;
};
type FamiliaDev = { id: string; nome: string; membros: MembroDev[] };
type ItemAuditoria = {
  id: string;
  quando: string;
  usuarioId: string | null;
  familiaId: string | null;
  acao: string;
  entidade: string;
  entidadeId: string | null;
  antes: unknown;
  depois: unknown;
};
type ItemLixeira = {
  entidade: string;
  id: string;
  familiaId: string;
  excluidoEm: string;
  dados: Record<string, unknown> | null;
};
const ENTIDADES: { valor: string; rotulo: string }[] = [
  { valor: "lancamento", rotulo: "Lançamentos" },
  { valor: "conta_pagar", rotulo: "Contas a pagar" },
  { valor: "conta", rotulo: "Contas e cartões" },
  { valor: "categoria", rotulo: "Categorias" },
  { valor: "sugestao", rotulo: "Sugestões" },
  { valor: "membro", rotulo: "Membros" },
  { valor: "visibilidade", rotulo: "Visibilidade" },
  { valor: "cartao_repasse", rotulo: "Repasses de cartão" },
];

function resumoItem(i: ItemLixeira): string {
  const d = i.dados ?? {};
  const texto = [d.descricao, d.nome, d.estabelecimento, d.favorecido].find(
    (v) => typeof v === "string" && v,
  );
  const valor =
    typeof d.valorCentavos === "number"
      ? ` · R$ ${(d.valorCentavos / 100).toFixed(2).replace(".", ",")}`
      : "";
  return `${(texto as string | undefined) ?? i.id.slice(0, 8)}${valor}`;
}
type Aba = "familias" | "auditoria" | "lixeira";

const ACOES = [
  "incluir",
  "editar",
  "excluir",
  "reativar",
  "login",
  "login_falhou",
  "trocar_senha",
  "resetar_senha",
  "visibilidade",
  "acesso_dev",
  "ativar_dev",
];

/** Painel de suporte (só conta dev): famílias, auditoria global e lixeira. Todo acesso é auditado. */
export default function PainelDev() {
  const { eu } = useSessao();
  const [aba, setAba] = useState<Aba>("familias");
  if (!eu?.eDev)
    return (
      <Tela titulo="Suporte">
        <Faixa texto="Só a conta de suporte acessa este painel." tom="alerta" />
      </Tela>
    );
  return (
    <>
      <Stack.Screen options={{ title: "Painel de suporte" }} />
      <Tela semTopo larguraMaxima={980}>
        <View style={{ marginTop: 8 }}>
          <Segmentos<Aba>
            opcoes={[
              { valor: "familias", rotulo: "Famílias" },
              { valor: "auditoria", rotulo: "Auditoria" },
              { valor: "lixeira", rotulo: "Lixeira" },
            ]}
            valor={aba}
            aoMudar={setAba}
          />
        </View>
        <Faixa texto="Todo acesso a dados de família por este painel fica registrado na auditoria." />
        {aba === "familias" ? <Familias /> : aba === "auditoria" ? <Auditoria /> : <Lixeira />}
      </Tela>
    </>
  );
}

function Familias() {
  const { dados, erro, carregando, recarregar } = useDados(
    () => api<FamiliaDev[]>("/api/dev/familias"),
    [],
  );
  const [nova, setNova] = useState(false);
  const [senha, setSenha] = useState<{ nome: string; senha: string } | null>(null);
  const [membro, setMembro] = useState<MembroDev | null>(null);

  async function resetar(m: MembroDev) {
    if (
      !(await confirmar(
        "Resetar senha",
        `Gerar senha temporária para ${m.nome}? As sessões dessa pessoa serão encerradas.`,
        "Resetar",
      ))
    )
      return;
    try {
      const r = await api<{ senhaTemporaria: string }>(
        `/api/dev/usuarios/${m.usuarioId}/resetar-senha`,
        { metodo: "POST" },
      );
      setMembro(null);
      setSenha({ nome: m.nome, senha: r.senhaTemporaria });
    } catch (e) {
      setMembro(null);
      setSenha(null);
      avisar("Não foi possível concluir", e instanceof ErroApi ? e.message : "Tente de novo.");
    }
  }

  return (
    <>
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <View style={{ margin: 16, marginBottom: 0 }}>
        <Botao titulo="Nova família" estilo="tingido" aoTocar={() => setNova(true)} />
      </View>
      {carregando && !dados ? (
        <Carregando />
      ) : (
        (dados ?? []).map((f) => (
          <Grupo key={f.id} titulo={`${f.nome} · ${f.membros.length} pessoa(s)`}>
            {f.membros.map((m) => (
              <Linha
                key={m.id}
                icone="person"
                corIcone={m.papel === "admin_familia" ? "#5856d6" : "#8e8e93"}
                titulo={m.nome}
                subtitulo={m.email}
                direita={
                  m.senhaTemporaria ? (
                    <Selo texto="1º acesso pendente" tom="alerta" />
                  ) : (
                    <Selo texto={m.papel === "admin_familia" ? "Admin" : "Adulto"} />
                  )
                }
                aoTocar={() => setMembro(m)}
                seta
              />
            ))}
          </Grupo>
        ))
      )}
      <NovaFamilia
        visivel={nova}
        aoFechar={() => setNova(false)}
        aoCriar={(nome, s) => {
          setNova(false);
          setSenha({ nome, senha: s });
          void recarregar();
        }}
      />
      <Folha visivel={!!membro} aoFechar={() => setMembro(null)} titulo={membro?.nome ?? ""}>
        {membro ? (
          <View style={{ paddingBottom: 16 }}>
            <Grupo>
              <Linha titulo="E-mail" valor={membro.email} />
              <Linha titulo="Papel" valor={membro.papel} />
            </Grupo>
            <View style={{ margin: 16 }}>
              <Botao titulo="Resetar senha" estilo="tingido" aoTocar={() => resetar(membro)} />
            </View>
          </View>
        ) : null}
      </Folha>
      <Folha
        visivel={!!senha}
        aoFechar={() => setSenha(null)}
        titulo="Senha temporária"
        acaoTitulo="OK"
        aoAcao={() => setSenha(null)}
      >
        {senha ? <SenhaTemporaria nome={senha.nome} senha={senha.senha} /> : null}
      </Folha>
    </>
  );
}

function NovaFamilia({
  visivel,
  aoFechar,
  aoCriar,
}: {
  visivel: boolean;
  aoFechar: () => void;
  aoCriar: (nome: string, senha: string) => void;
}) {
  const [familia, setFamilia] = useState("");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function salvar() {
    if (!familia.trim() || !nome.trim() || !email.trim()) return setErro("Preencha tudo.");
    setOcupado(true);
    setErro(null);
    try {
      const r = await api<{ senhaTemporaria: string }>("/api/dev/familias", {
        corpo: { nome: familia.trim(), admin: { nome: nome.trim(), email: email.trim() } },
      });
      aoCriar(nome.trim(), r.senhaTemporaria);
      setFamilia("");
      setNome("");
      setEmail("");
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível criar.");
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo="Nova família"
      acaoTitulo={ocupado ? "..." : "Criar"}
      aoAcao={salvar}
      acaoDesativada={ocupado}
    >
      <View style={{ gap: 14, padding: 16 }}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <Campo
          rotulo="Nome da família"
          value={familia}
          onChangeText={setFamilia}
          placeholder="Ex.: Família Silva"
        />
        <Campo
          rotulo="Nome do administrador"
          value={nome}
          onChangeText={setNome}
          autoCapitalize="words"
        />
        <Campo
          rotulo="E-mail do administrador"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <Texto variante="nota" cor="suave">
          A família ganha uma chave de criptografia própria e as categorias padrão. O administrador
          recebe senha temporária.
        </Texto>
      </View>
    </Folha>
  );
}

function Auditoria() {
  const { cor } = useTema();
  const familias = useDados(() => api<FamiliaDev[]>("/api/dev/familias"), []);
  const [familiaId, setFamiliaId] = useState<string | null>(null);
  const [acao, setAcao] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);
  const [aberto, setAberto] = useState<ItemAuditoria | null>(null);
  const q = new URLSearchParams({
    pagina: String(pagina),
    ...(familiaId ? { familiaId } : {}),
    ...(acao ? { acao } : {}),
  }).toString();
  const { dados, erro, carregando } = useDados(
    () => api<{ itens: ItemAuditoria[]; temMais: boolean }>(`/api/dev/auditoria?${q}`),
    [q],
  );
  const nomeFamilia = (id: string | null) =>
    (familias.dados ?? []).find((f) => f.id === id)?.nome ?? (id ? id.slice(0, 8) : "sistema");
  const nomeUsuario = (id: string | null) => {
    for (const f of familias.dados ?? [])
      for (const m of f.membros) if (m.usuarioId === id) return m.nome;
    return id ? id.slice(0, 8) : "—";
  };
  return (
    <>
      <Grupo titulo="Filtros">
        <Seletor
          rotulo="Família"
          valor={familiaId}
          aoMudar={(v) => {
            setFamiliaId(v);
            setPagina(1);
          }}
          opcoes={(familias.dados ?? []).map((f) => ({ valor: f.id, rotulo: f.nome }))}
          permitirNenhum="Todas"
          vazio="Todas"
        />
        <Seletor
          rotulo="Ação"
          valor={acao}
          aoMudar={(v) => {
            setAcao(v);
            setPagina(1);
          }}
          opcoes={ACOES.map((a) => ({ valor: a, rotulo: a }))}
          permitirNenhum="Todas"
          vazio="Todas"
        />
      </Grupo>
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {carregando && !dados ? (
        <Carregando />
      ) : (
        <Grupo titulo={`Página ${pagina}`}>
          {(dados?.itens ?? []).map((i) => (
            <Linha
              key={i.id}
              titulo={`${i.acao} · ${i.entidade}`}
              subtitulo={`${new Date(i.quando).toLocaleString("pt-BR")} · ${nomeUsuario(i.usuarioId)} · ${nomeFamilia(i.familiaId)}`}
              aoTocar={() => setAberto(i)}
            />
          ))}
        </Grupo>
      )}
      <View style={{ flexDirection: "row", gap: 12, margin: 16 }}>
        <Botao
          titulo="Anterior"
          estilo="tingido"
          largo={false}
          style={{ flex: 1 }}
          desativado={pagina <= 1}
          aoTocar={() => setPagina((p) => p - 1)}
        />
        <Botao
          titulo="Próxima"
          estilo="tingido"
          largo={false}
          style={{ flex: 1 }}
          desativado={!dados?.temMais}
          aoTocar={() => setPagina((p) => p + 1)}
        />
      </View>
      <Folha
        visivel={!!aberto}
        aoFechar={() => setAberto(null)}
        titulo={aberto ? `${aberto.acao} · ${aberto.entidade}` : ""}
      >
        {aberto ? (
          <View style={{ padding: 16, gap: 12 }}>
            <Texto variante="nota" cor="suave">
              {new Date(aberto.quando).toLocaleString("pt-BR")} · {nomeUsuario(aberto.usuarioId)} ·{" "}
              {nomeFamilia(aberto.familiaId)}
            </Texto>
            {(["antes", "depois"] as const).map((k) =>
              aberto[k] != null ? (
                <View key={k} style={{ gap: 6 }}>
                  <Texto variante="destaque">{k === "antes" ? "Antes" : "Depois"}</Texto>
                  <ScrollView
                    horizontal
                    style={{ backgroundColor: cor.superficie, borderRadius: 10, padding: 12 }}
                  >
                    <Texto variante="nota" style={{ fontFamily: "monospace" }} selectable>
                      {JSON.stringify(aberto[k], null, 2)}
                    </Texto>
                  </ScrollView>
                </View>
              ) : null,
            )}
          </View>
        ) : null}
      </Folha>
    </>
  );
}

function Lixeira() {
  const familias = useDados(() => api<FamiliaDev[]>("/api/dev/familias"), []);
  const [familiaId, setFamiliaId] = useState<string | null>(null);
  const [entidade, setEntidade] = useState("lancamento");
  const [pagina, setPagina] = useState(1);
  const q = new URLSearchParams({
    entidade,
    pagina: String(pagina),
    ...(familiaId ? { familiaId } : {}),
  }).toString();
  const { dados, erro, carregando, recarregar } = useDados(
    () => api<{ itens: ItemLixeira[]; temMais: boolean }>(`/api/dev/lixeira?${q}`),
    [q],
  );
  const itens = dados?.itens ?? [];
  async function reativar(i: ItemLixeira) {
    if (!(await confirmar("Reativar", `Reativar "${resumoItem(i)}"?`, "Reativar"))) return;
    try {
      await api("/api/dev/reativar", { corpo: { entidade: i.entidade, id: i.id } });
      void recarregar();
    } catch (e) {
      avisar("Não foi possível reativar", e instanceof ErroApi ? e.message : "Tente de novo.");
    }
  }
  return (
    <>
      <Grupo titulo="Filtro">
        <Seletor
          rotulo="Tipo"
          valor={entidade}
          aoMudar={(v) => {
            if (v) {
              setEntidade(v);
              setPagina(1);
            }
          }}
          opcoes={ENTIDADES}
        />
        <Seletor
          rotulo="Família"
          valor={familiaId}
          aoMudar={(v) => {
            setFamiliaId(v);
            setPagina(1);
          }}
          opcoes={(familias.dados ?? []).map((f) => ({ valor: f.id, rotulo: f.nome }))}
          permitirNenhum="Todas"
          vazio="Todas"
        />
      </Grupo>
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      {carregando && !dados ? (
        <Carregando />
      ) : (
        <Grupo titulo="Excluídos" rodape="Nada é apagado de verdade. Só esta conta reativa.">
          {itens.length === 0 ? (
            <Linha titulo="Nada excluído aqui" />
          ) : (
            itens.map((i) => (
              <Linha
                key={`${i.entidade}-${i.id}`}
                titulo={resumoItem(i)}
                subtitulo={`excluído em ${new Date(i.excluidoEm).toLocaleString("pt-BR")}`}
                direita={
                  <Pressable onPress={() => reativar(i)} accessibilityRole="button" hitSlop={8}>
                    <Texto cor="primaria">Reativar</Texto>
                  </Pressable>
                }
              />
            ))
          )}
        </Grupo>
      )}
      {pagina > 1 || dados?.temMais ? (
        <View style={{ flexDirection: "row", gap: 12, margin: 16 }}>
          <Botao
            titulo="Anterior"
            estilo="tingido"
            largo={false}
            style={{ flex: 1 }}
            desativado={pagina <= 1}
            aoTocar={() => setPagina((p) => p - 1)}
          />
          <Botao
            titulo="Próxima"
            estilo="tingido"
            largo={false}
            style={{ flex: 1 }}
            desativado={!dados?.temMais}
            aoTocar={() => setPagina((p) => p + 1)}
          />
        </View>
      ) : null}
    </>
  );
}
