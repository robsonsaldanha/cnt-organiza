# Segurança

Origem: [design §9–10](superpowers/specs/2026-12-15-cnt-organiza-design.md#10-segurança-e-lgpd-robson--claude).

## Criptografia de dados

- **AES-256-GCM** na aplicação, **chave por família** (envelope encryption).
- A chave de cada família é guardada cifrada no banco; a **chave-mestra** fica só no `.env` da VPS (permissão restrita, fora do repo).
- Campos cifrados: valores, descrições, estabelecimentos, observações, dados pessoais (nome, telefone etc.). Colunas cifradas terminam em `_cifrado`.
- E-mail de login: **hash HMAC** para busca + versão cifrada.
- Não é ponta a ponta: a API decifra para calcular totais, permitir suporte e visibilidade configurável. A **privacidade entre adultos é garantida por permissão + auditoria**. Ver [ADR 0002](decisoes/0002-chave-por-familia.md).
- Notificações bancárias são interpretadas **no celular**; o texto bruto nunca sai do aparelho.

## Senhas e acesso

- Hash **argon2id**.
- **Conta dev:** ativada por **código de uso único** gerado na VPS no primeiro deploy (visível só por SSH). O primeiro acesso exige o código e então define a senha.
- **Todo usuário novo** e **toda senha resetada** recebem senha temporária: expira em **48h**, troca obrigatória no próximo login.
- Bloqueio temporário após tentativas erradas de login.
- Sessão: token de acesso curto + refresh token rotativo; no app, armazenamento seguro do Android (Keystore). Biometria opcional para desbloquear o app.

## Auditoria

Registra quem, quando, o quê e antes/depois (cifrados) para: inclusão, edição, exclusão, reativação, login, reset de senha, mudança de permissão/visibilidade e **todo acesso da conta dev a dados de uma família**.

## Exclusão lógica

Tudo é excluído logicamente (`excluido_em`, `excluido_por`). Só a conta dev reativa.

## Infra

- HTTPS obrigatório.
- MySQL: não alterar configuração global; usuário do projeto só `@'localhost'` com privilégios só no banco do projeto. Exposição de rede: ver [pendência](pendencias/2026-12-15-1200-revisar-exposicao-mysql.md).
- Logs sem dado sensível. Backup diário do banco, cifrado.
- Repo público: nenhum segredo versionado.

## LGPD (preparação)

Estrutura prevista para termos/consentimento, exportação e anonimização de dados do usuário. Telas no futuro.
