import { Botao, Campo, Faixa, Texto } from "@organiza/ui";
import { router } from "expo-router";
import { useState } from "react";
import { Marca } from "../componentes/Marca";
import { TelaAcesso } from "../componentes/TelaAcesso";
import { api, ErroApi } from "../lib/api";

/** Primeiro acesso (ou recuperação) da conta dev com o código de uso único gerado na VPS. */
export default function Ativar() {
  const [codigo, setCodigo] = useState("");
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    if (senha.length < 10) return setErro("A senha precisa ter pelo menos 10 caracteres.");
    if (senha !== confirma) return setErro("As senhas não conferem.");
    setErro(null);
    setEnviando(true);
    try {
      await api("/api/dev/ativar", { corpo: { codigo: codigo.trim(), senha }, semSessao: true });
      setOk(true);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível ativar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <TelaAcesso>
      <Marca subtitulo="Ativação da conta de suporte" />
      {ok ? (
        <>
          <Faixa
            texto="Conta ativada. Entre com o e-mail de suporte e a senha que você escolheu."
            tom="sucesso"
          />
          <Botao titulo="Ir para o login" aoTocar={() => router.replace("/entrar")} />
        </>
      ) : (
        <>
          {erro ? <Faixa texto={erro} tom="perigo" /> : null}
          <Campo
            rotulo="Código de ativação"
            value={codigo}
            onChangeText={setCodigo}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="XXXX-XXXX-XXXX"
            ajuda="Diferencia maiúsculas e minúsculas. Vale 24 horas e só uma vez."
          />
          <Campo
            rotulo="Nova senha"
            value={senha}
            onChangeText={setSenha}
            secureTextEntry
            autoComplete="new-password"
            placeholder="Mínimo de 10 caracteres"
          />
          <Campo
            rotulo="Confirme a senha"
            value={confirma}
            onChangeText={setConfirma}
            secureTextEntry
            autoComplete="new-password"
            onSubmitEditing={enviar}
          />
          <Botao titulo="Ativar" aoTocar={enviar} carregando={enviando} />
          <Botao titulo="Voltar" estilo="simples" aoTocar={() => router.replace("/entrar")} />
          <Texto variante="nota" cor="suave" style={{ textAlign: "center" }}>
            Só para a conta de suporte. Usuários da família entram com a senha temporária recebida
            do administrador.
          </Texto>
        </>
      )}
    </TelaAcesso>
  );
}
