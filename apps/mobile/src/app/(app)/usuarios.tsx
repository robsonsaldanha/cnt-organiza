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
} from "@organiza/ui";
import { Stack } from "expo-router/stack";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { SenhaTemporaria } from "../../componentes/SenhaTemporaria";
import { api, ErroApi } from "../../lib/api";
import { confirmar } from "../../lib/dialogo";
import { useSessao } from "../../lib/sessao";
import { useDados } from "../../lib/useDados";

type Papel = "admin_familia" | "adulto";
type Membro = {
  id: string;
  usuarioId: string;
  nome: string;
  email: string;
  papel: Papel;
  senhaTemporaria: boolean;
};

const NOME_PAPEL: Record<string, string> = {
  admin_familia: "Administrador",
  adulto: "Adulto",
  dependente: "Dependente",
};

/** Tela de usuários (só admin da família): lista, cadastra, reseta senha e remove. */
export default function Usuarios() {
  const { familia, eu, ehAdmin } = useSessao();
  const fid = familia?.id ?? "";
  const { dados, erro, carregando, recarregando, recarregar } = useDados(
    () => api<Membro[]>(`/api/familias/${fid}/membros`),
    [fid],
  );
  const [novo, setNovo] = useState(false);
  const [selecionado, setSelecionado] = useState<Membro | null>(null);
  const [senha, setSenha] = useState<{ nome: string; senha: string } | null>(null);

  if (!ehAdmin)
    return (
      <Tela titulo="Usuários">
        <Faixa texto="Só o administrador da família vê esta tela." tom="alerta" />
      </Tela>
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: "Usuários",
          headerRight: () => (
            <Pressable onPress={() => setNovo(true)} accessibilityRole="button" hitSlop={10}>
              <Texto cor="primaria" variante="destaque">
                Adicionar
              </Texto>
            </Pressable>
          ),
        }}
      />
      <Tela recarregando={recarregando} aoRecarregar={recarregar} semTopo>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        {carregando ? (
          <Carregando />
        ) : (
          <Grupo
            titulo={`${familia?.nome ?? ""} · ${dados?.length ?? 0} pessoas`}
            rodape="Toque em alguém para resetar a senha ou remover da família."
          >
            {(dados ?? []).map((m) => (
              <Linha
                key={m.id}
                icone="person"
                corIcone={m.papel === "admin_familia" ? "#5856d6" : "#8e8e93"}
                titulo={m.usuarioId === eu?.id ? `${m.nome} (você)` : m.nome}
                subtitulo={m.email}
                direita={
                  m.senhaTemporaria ? (
                    <Selo texto="1º acesso pendente" tom="alerta" />
                  ) : (
                    <Selo texto={NOME_PAPEL[m.papel] ?? m.papel} />
                  )
                }
                aoTocar={() => setSelecionado(m)}
                seta
              />
            ))}
          </Grupo>
        )}
      </Tela>

      <NovoMembro
        visivel={novo}
        fid={fid}
        aoFechar={() => setNovo(false)}
        aoCriar={(nome, s) => {
          setNovo(false);
          setSenha({ nome, senha: s });
          void recarregar();
        }}
      />

      <Folha
        visivel={!!selecionado}
        aoFechar={() => setSelecionado(null)}
        titulo={selecionado?.nome ?? ""}
      >
        {selecionado ? (
          <AcoesMembro
            membro={selecionado}
            fid={fid}
            souEu={selecionado.usuarioId === eu?.id}
            aoResetar={(s) => {
              setSenha({ nome: selecionado.nome, senha: s });
              setSelecionado(null);
              void recarregar();
            }}
            aoRemover={() => {
              setSelecionado(null);
              void recarregar();
            }}
          />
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

function NovoMembro({
  visivel,
  fid,
  aoFechar,
  aoCriar,
}: {
  visivel: boolean;
  fid: string;
  aoFechar: () => void;
  aoCriar: (nome: string, senha: string) => void;
}) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<Papel>("adulto");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function salvar() {
    if (!nome.trim() || !email.trim()) return setErro("Preencha nome e e-mail.");
    setEnviando(true);
    setErro(null);
    try {
      const r = await api<{ senhaTemporaria: string }>(`/api/familias/${fid}/membros`, {
        corpo: { nome: nome.trim(), email: email.trim(), papel },
      });
      aoCriar(nome.trim(), r.senhaTemporaria);
      setNome("");
      setEmail("");
      setPapel("adulto");
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível cadastrar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Folha
      visivel={visivel}
      aoFechar={aoFechar}
      titulo="Nova pessoa"
      acaoTitulo={enviando ? "..." : "Salvar"}
      aoAcao={salvar}
      acaoDesativada={enviando}
    >
      <View style={{ gap: 14, padding: 16 }}>
        {erro ? <Faixa texto={erro} tom="perigo" /> : null}
        <Campo
          rotulo="Nome"
          value={nome}
          onChangeText={setNome}
          autoCapitalize="words"
          placeholder="Nome completo"
        />
        <Campo
          rotulo="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="pessoa@exemplo.com"
        />
        <Texto variante="nota" cor="suave" style={{ marginHorizontal: 16 }}>
          Papel
        </Texto>
        <Segmentos<Papel>
          opcoes={[
            { valor: "adulto", rotulo: "Adulto" },
            { valor: "admin_familia", rotulo: "Administrador" },
          ]}
          valor={papel}
          aoMudar={setPapel}
        />
        <Texto variante="nota" cor="suave" style={{ marginHorizontal: 16 }}>
          O sistema gera uma senha temporária. Gastos individuais da pessoa ficam privados até você
          liberar em "Quem vê quem".
        </Texto>
      </View>
    </Folha>
  );
}

function AcoesMembro({
  membro,
  fid,
  souEu,
  aoResetar,
  aoRemover,
}: {
  membro: Membro;
  fid: string;
  souEu: boolean;
  aoResetar: (s: string) => void;
  aoRemover: () => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function resetar() {
    if (
      !(await confirmar(
        "Resetar senha",
        `${membro.nome} vai precisar entrar com uma nova senha temporária. As sessões abertas dessa pessoa serão encerradas.`,
        "Resetar",
      ))
    )
      return;
    setOcupado(true);
    try {
      const r = await api<{ senhaTemporaria: string }>(
        `/api/familias/${fid}/membros/${membro.id}/resetar-senha`,
        { metodo: "POST" },
      );
      aoResetar(r.senhaTemporaria);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível resetar.");
    } finally {
      setOcupado(false);
    }
  }

  async function remover() {
    if (
      !(await confirmar(
        "Remover da família",
        `${membro.nome} perde o acesso. Nada é apagado: o suporte pode reativar.`,
        "Remover",
        true,
      ))
    )
      return;
    setOcupado(true);
    try {
      await api(`/api/familias/${fid}/membros/${membro.id}`, { metodo: "DELETE" });
      aoRemover();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível remover.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <View style={{ paddingBottom: 16 }}>
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Grupo>
        <Linha titulo="E-mail" valor={membro.email} />
        <Linha titulo="Papel" valor={NOME_PAPEL[membro.papel] ?? membro.papel} />
        <Linha titulo="Primeiro acesso" valor={membro.senhaTemporaria ? "pendente" : "feito"} />
      </Grupo>
      <View style={{ gap: 10, marginHorizontal: 16, marginTop: 24 }}>
        <Botao titulo="Resetar senha" estilo="tingido" aoTocar={resetar} carregando={ocupado} />
        {!souEu ? (
          <Botao
            titulo="Remover da família"
            estilo="perigo"
            aoTocar={remover}
            desativado={ocupado}
          />
        ) : null}
      </View>
    </View>
  );
}
