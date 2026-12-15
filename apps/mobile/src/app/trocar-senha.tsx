import { Botao, Campo, Faixa, Texto } from "@organiza/ui";
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Marca } from "../componentes/Marca";
import { TelaAcesso } from "../componentes/TelaAcesso";
import { ErroApi } from "../lib/api";
import { useSessao } from "../lib/sessao";

/** Troca de senha: obrigatória após senha temporária; também acessível pelos Ajustes. */
export default function TrocarSenha() {
  const { eu, trocarSenha, sair } = useSessao();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirma, setConfirma] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (!eu) return <Redirect href="/entrar" />;
  const obrigatoria = eu.trocaSenha;

  async function enviar() {
    if (nova.length < 10) return setErro("A nova senha precisa ter pelo menos 10 caracteres.");
    if (nova !== confirma) return setErro("As senhas não conferem.");
    if (nova === atual) return setErro("A nova senha precisa ser diferente da atual.");
    setErro(null);
    setEnviando(true);
    try {
      await trocarSenha(atual, nova);
      router.replace("/");
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível trocar a senha.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <TelaAcesso>
      <Marca
        subtitulo={
          obrigatoria
            ? `Olá, ${eu.nome.split(" ")[0]}! Crie sua senha para continuar.`
            : "Trocar senha"
        }
      />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Campo
        rotulo={obrigatoria ? "Senha temporária" : "Senha atual"}
        value={atual}
        onChangeText={setAtual}
        secureTextEntry
        autoComplete="current-password"
      />
      <Campo
        rotulo="Nova senha"
        value={nova}
        onChangeText={setNova}
        secureTextEntry
        autoComplete="new-password"
        ajuda="Mínimo de 10 caracteres."
      />
      <Campo
        rotulo="Confirme a nova senha"
        value={confirma}
        onChangeText={setConfirma}
        secureTextEntry
        autoComplete="new-password"
        onSubmitEditing={enviar}
      />
      <Botao titulo="Salvar senha" aoTocar={enviar} carregando={enviando} />
      {obrigatoria ? (
        <Botao titulo="Sair" estilo="simples" aoTocar={sair} />
      ) : (
        <Botao titulo="Cancelar" estilo="simples" aoTocar={() => router.back()} />
      )}
      <Texto variante="nota" cor="suave" style={{ textAlign: "center" }}>
        Ao trocar a senha, as outras sessões abertas são encerradas.
      </Texto>
    </TelaAcesso>
  );
}
