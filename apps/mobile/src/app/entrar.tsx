import { Botao, Campo, Faixa, Texto } from "@organiza/ui";
import { Link, Redirect } from "expo-router";
import { useRef, useState } from "react";
import type { TextInputInstance } from "react-native";
import { Marca } from "../componentes/Marca";
import { TelaAcesso } from "../componentes/TelaAcesso";
import { ErroApi } from "../lib/api";
import { useSessao } from "../lib/sessao";

export default function Entrar() {
  const { eu, entrar } = useSessao();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campoSenha = useRef<TextInputInstance>(null);

  if (eu) return <Redirect href="/" />;

  async function enviar() {
    if (!email.trim() || !senha) {
      setErro("Preencha e-mail e senha.");
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      await entrar(email.trim(), senha);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível entrar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <TelaAcesso>
      <Marca subtitulo="Finanças e rotina da família, num lugar só." />
      {erro ? <Faixa texto={erro} tom="perigo" /> : null}
      <Campo
        rotulo="E-mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => campoSenha.current?.focus()}
        placeholder="voce@exemplo.com"
      />
      <Campo
        ref={campoSenha}
        rotulo="Senha"
        value={senha}
        onChangeText={setSenha}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={enviar}
        placeholder="Sua senha"
      />
      <Botao titulo="Entrar" aoTocar={enviar} carregando={enviando} />
      <Texto variante="nota" cor="suave" style={{ textAlign: "center" }}>
        Esqueceu a senha? Peça ao administrador da sua família para resetar.
      </Texto>
      <Link href="/ativar" style={{ alignSelf: "center", marginTop: 8 }}>
        <Texto variante="nota" cor="primaria">
          Primeiro acesso do suporte
        </Texto>
      </Link>
    </TelaAcesso>
  );
}
