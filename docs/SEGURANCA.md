# Segurança

Origem: [design §9–10](superpowers/specs/2026-12-15-cnt-organiza-design.md#10-segurança-e-lgpd-robson--claude).

## Criptografia de dados

- **AES-256-GCM** na aplicação, **chave por família** (envelope encryption).
- A chave de cada família é guardada cifrada no banco (embrulhada por uma subchave da mestra, amarrada ao id da família); a **chave-mestra** fica só no `.env` da VPS (permissão restrita, fora do repo).
- **Cada valor fica amarrado ao seu lugar** (AAD = tabela, coluna e id da linha): um valor cifrado copiado para outra linha ou coluna não decifra. Ver [ADR 0005](decisoes/0005-cifra-com-aad.md).
- Campos cifrados: valores, descrições, estabelecimentos, observações, dados pessoais (nome, telefone etc.). Colunas cifradas terminam em `_cifrado`. Avisos de uma família usam a chave da família; os demais, a do sistema.
- E-mail de login: **hash HMAC** para busca + versão cifrada.
- **Uma chave HMAC por uso:** e-mail usa `CHAVE_HMAC`; IP da auditoria, link do APK e deduplicação de sugestões (recurso removido; a subchave ficou) usam subchaves derivadas dela (HKDF), cada uma só para o seu uso.
- Não é ponta a ponta: a API decifra para calcular totais, permitir suporte e visibilidade configurável. A **privacidade entre adultos é garantida por permissão + auditoria**. Ver [ADR 0002](decisoes/0002-chave-por-familia.md).
- O app **não lê notificações** dos bancos (removido em 2026-12-19, [ADR 0006](decisoes/0006-sem-leitura-de-notificacoes.md)); todo lançamento é manual.

## Senhas e acesso

- Hash **argon2id**.
- **Conta dev:** ativada por **código de uso único** gerado na VPS no primeiro deploy (visível só por SSH). O primeiro acesso exige o código e então define a senha.
- **Todo usuário novo** e **toda senha resetada** recebem senha temporária: expira em **48h**, troca obrigatória no próximo login.
- Bloqueio de 15 min após 5 erros seguidos de login; a resposta não revela se o e-mail existe nem se a conta está bloqueada (ver [usuarios](modulos/usuarios.md#login)).
- **Troca de senha:** errar a senha atual conta para o mesmo bloqueio. Ao bloquear, todas as sessões da pessoa caem (quem roubou um token de acesso não fica tentando).
- **Reset de senha:** o admin só reseta quem é apenas da família dele (nem suporte, nem quem participa de outra família); o dev não reseta outra conta de suporte.
- Limite de 10 tentativas/min por IP nas rotas de login, renovação, saída, ativação e senha. A API só aceita `X-Forwarded-For` vindo de `127.0.0.1` (o nginx), então o IP não pode ser forjado.
- Sessão: token de acesso curto + refresh token rotativo; no app, armazenamento seguro do Android (Keystore). Biometria opcional para desbloquear o app.
- Refresh reaproveitado (sinal de roubo): todas as sessões caem e fica `sessoes_revogadas` na auditoria.

## Auditoria

Registra quem, quando, o quê e antes/depois (cifrados) para: inclusão, edição, exclusão, reativação, login, troca e reset de senha (inclusive tentativas erradas na troca), sessões derrubadas, mudança de permissão/visibilidade (uma linha por mudança) e **todo acesso da conta dev a dados de uma família**. A lixeira vista pelo dev sem filtro de família registra o acesso na auditoria de cada família que apareceu.

## Exclusão lógica

Tudo é excluído logicamente (`excluido_em`, `excluido_por`). Só a conta dev reativa.

## Infra

- HTTPS obrigatório.
- MySQL: não alterar configuração global; usuário do projeto só `@'localhost'` com privilégios só no banco do projeto. Exposição de rede: ver [pendência](pendencias/2026-12-15-1200-revisar-exposicao-mysql.md).
- Logs sem dado sensível: corpo de requisição e `Authorization` são omitidos; token em URL (`?t=` do link do APK) aparece como `***` no log da API e essa rota fica fora do log de acesso do nginx; erro interno loga só o nome e o código, nunca a mensagem (erros do banco trazem os parâmetros da consulta).
- Escritas de vários passos (criar família + admin, cadastrar membro, resetar senha) rodam em transação: ou grava tudo, com auditoria, ou nada.
- Backup diário do banco, cifrado, 30 dias, restauração testada. Ver [DEPLOY.md](DEPLOY.md#backup-e-restauração).
- Repo público: nenhum segredo versionado.

## App e distribuição

- **Web:** CSP rígida (`script-src 'self'`, sem script inline), HSTS, `X-Frame-Options DENY`. O token de renovação fica no `localStorage` (decisão aceita: com a CSP, script de terceiros não roda na página); o de acesso só em memória.
- **Android:** tokens no `expo-secure-store`. `allowBackup` desligado: a fila local de notificações (texto bruto, só no aparelho) não vai para o backup do Google. Um item só sai da fila depois de enviado (se o app fechar no meio, nada se perde); ao sair da conta, a fila e o diagnóstico local são apagados.
- **Notificações:** só o resultado da leitura (banco, tipo, valor, estabelecimento) vai ao servidor; o texto bruto nunca sai do celular.
- **APK:** compilado num job sem acesso à chave; a assinatura roda em outro job, só em `main` ou disparo manual, sem executar código do projeto. Download só logado, por link assinado (HMAC) de 5 minutos.
- **Atualizações do app:** manifestos assinados com RSA (chave só na VPS; o app recusa manifesto sem assinatura válida do certificado embutido). Os arquivos servidos são o mesmo código público do site, sem login. O app só recebe código da mesma versão nativa.

## LGPD (preparação)

Estrutura prevista para termos/consentimento, exportação e anonimização de dados do usuário. Telas no futuro.

**Dados de saúde (Fitness):** dado pessoal sensível (LGPD, art. 11). Só a própria pessoa vê; todo o conteúdo é cifrado; a auditoria registra a ação sem o conteúdo de saúde; o aviso de que o app não substitui profissionais é confirmado no primeiro cadastro. Detalhes em [modulos/fitness.md](modulos/fitness.md).
