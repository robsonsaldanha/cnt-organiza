# CNT Organiza — Design

Data: 2026-12-15 · Status: aguardando aprovação

Legenda: **[Robson]** = decidido pelo dono do produto. **[Claude]** = decisão técnica do Claude (responsável técnico), corrigível.

## 1. Intenção e porquê

App de organização pessoal e familiar: finanças, rotinas, tarefas e o que vier. Hoje o casal (Robson e esposa) controla tudo numa planilha (contas a pagar, datas de pagamento), que **desatualiza** porque lançar exige sentar e digitar depois. O app resolve isso lançando no momento em que o dinheiro se move — principalmente a partir das **notificações dos bancos no celular**, confirmadas com um toque.

Uso inicial: Robson e esposa (dois celulares Android). Construído para, no futuro, atender outras famílias (multi-família, LGPD, suporte pelo dono do sistema). Precisa ser bonito e profissional, com aparência iOS mesmo no Android. **[Robson]**

## 2. Objetivos, não-objetivos, antiobjetivos

**Objetivos (v1)**
- Base: login, famílias, usuários, papéis, permissões, auditoria, exclusão lógica, painel dev, painel de usuários da família.
- Módulo Finanças: contas a pagar, lançamentos de gastos/receitas (família e individuais), contas/cartões, visão do mês, leitura de notificações bancárias com confirmação.
- App Android (APK instalado direto) + site web com login, mesmo código.
- Fluxo de projeto: repo `cnt-organiza`, `CLAUDE.md`, `docs/` como cérebro, skills `organiza-*` no repo.

**Não-objetivos (v1)**
- Play Store (depois). iOS (ninguém usa hoje).
- Telas de filhos/dependentes, mesada e controle parental — o **modelo de dados** já suporta, as telas ficam para depois. **[Robson]**
- Rotinas, tarefas e outros módulos — vêm depois de Finanças.
- Movimentar dinheiro real, bloquear cartão real, Open Finance. O app **registra e controla**, não transaciona.

**Antiobjetivos (falha mesmo se “funcionar”)**
- Lançar algo sem confirmação humana. **[Robson]**
- Fluxo burocrático: confirmar um lançamento não pode exigir mais que abrir + revisar + 1 toque.
- Dado sensível legível no banco de dados ou em log.
- Dado apagado de verdade (tudo é exclusão lógica). **[Robson]**
- Visual de “site” ou de Material Design: precisa parecer app iOS.

## 3. Restrições

- Servidor: VPS existente (alias `ssh cnt-vps`; host e porta ficam só na config SSH local, fora do repo), MySQL já instalado. Banco e usuário MySQL **exclusivos** do projeto. **[Robson]**
- Base visual: `github.com/robsonsaldanha/cnt-front-end` (tokens, temas, componentes). **[Robson]**
- Repo público no GitHub `cnt-organiza`; Claude conduz todo o fluxo git sem pedir autorização. **[Robson]** → Repo público significa: **nenhum segredo no repo** (chaves, senhas, `.env` só na VPS e fora do git).
- Desenvolvimento em mais de um computador: tudo que guia o trabalho (skills, docs, handoffs, pendências) vive no repo. **[Robson]**
- Celulares Android.

## 4. Abordagens consideradas

| | Abordagem | Troca |
|---|---|---|
| A | App web instalável (React + Vite) + API | Um código, atualiza na hora, sem loja. **Não lê notificações de outros apps.** |
| B | Laravel com telas no servidor | Reaproveita PHP da VPS. Sensação de site. **Descartada pelo Robson.** |
| C | **App nativo (Expo/React Native) + web pelo mesmo código** | Acesso nativo (notificações, biometria, widget futuro). APK para mudanças nativas. |

**Escolhida: C.** **[Robson]** Motivo decisivo: ler notificações bancárias exige código nativo Android. Mitigações do custo do C **[Claude]**: Expo gera app e web do mesmo código (Expo Router + react-native-web); atualizações JS chegam por OTA (expo-updates com servidor próprio na VPS), só mudança nativa exige novo APK.

## 5. Arquitetura **[Claude]**

- **Monorepo** (npm workspaces — já instalado, Expo suporta bem):
  - `apps/mobile` — Expo (SDK atual), Expo Router, TypeScript. Gera APK Android e build web.
  - `apps/api` — Node + TypeScript, Fastify, Drizzle ORM (MySQL), Zod para validação.
  - `packages/ui` — design system estilo iOS em React Native, alimentado pelos tokens do `cnt-front-end`.
  - `packages/shared` — tipos, schemas Zod compartilhados, leitores de notificação bancária.
  - `docs/`, `.claude/skills/`, `CLAUDE.md`.
- **Web**: build estático do Expo servido pelo nginx da VPS; API em `/api`. O painel dev e a tela de usuários vivem no mesmo app, com rotas que só aparecem na web.
- **Domínio**: proposta `organiza.cntoficial.com.br` com HTTPS (Let's Encrypt). A confirmar com Robson no plano (precisa DNS).
- **Processo na VPS**: API sob systemd (ou pm2), atrás de nginx. Deploy via skill `organiza-deploy` (git pull + build + migrações + restart + checagem).
- **Build do APK**: EAS Build local ou na nuvem Expo (gratuito para uso baixo); APK distribuído por link no próprio site (área logada). Assinatura com keystore guardada fora do repo.
- **Atualização OTA**: servidor de updates compatível com expo-updates hospedado na VPS.

## 6. Visual **[Robson] + [Claude]**

- Aparência iOS no Android: tab bar inferior, navegação em pilha com gesto de voltar, large titles, listas agrupadas (inset grouped), toggles iOS, folhas (bottom sheets) com alças, swipe-to-action em linhas (editar/excluir), haptics, blur nas barras, fonte do sistema com escala tipográfica iOS.
- `cnt-front-end` é CSS/HTML; React Native não usa CSS. Portamos **tokens** (cores, tipografia, espaçamentos, raios, sombras, temas claro/escuro/estilos) para `packages/ui` e reconstruímos os componentes no padrão iOS. A identidade é a da CNT.
- Web: mesmo visual, adaptado a telas largas (painéis dev/usuários usam layout de desktop com sidebar inspirada no `base-sidebar`).

## 7. Modelo de domínio

**Família (grupo)**: tem membros. Usuário pertence a uma ou mais famílias (v1: uma).

**Papéis**
- `dev` (sistema): acesso total a todas as famílias, painel de suporte, auditoria global, reativar excluídos. Só na web. Conta: e-mail definido em `DEV_EMAIL` no `.env` da VPS (fora do repo). **[Robson]**
- `admin_familia`: gerencia membros da família, reseta senhas, configura visibilidade, contas conjuntas, cartões repassados. Conta inicial: a do Robson, criada pelo dev (e-mail não versionado). **[Robson]**
- `adulto` (membro): usa o app, vê dados da família + os seus.
- `dependente` (futuro): modelo pronto; responsável vê tudo dele. **[Robson]**

**Visibilidade**
- Dado de família: visível a todos os membros.
- Dado individual entre adultos: **privado por padrão**. Configuração **por família**: o `admin_familia` define **quem pode ver os individuais de quem** (pares "A vê B"), ligando e desligando quando quiser. **[Robson]** Implementação: tabela de permissões de visibilidade (família, quem vê, quem é visto), consultada em toda leitura e auditada a cada mudança.
- Quando a visibilidade de alguém muda, a pessoa afetada é **avisada no app**. **[Claude]** (proposto, não contestado)
- Dependente: sempre visível ao responsável.

**Finanças**
- **Conta financeira**: pessoal por padrão; **conjunta** opcional, habilitada pelo admin. **[Robson]** Tipos: corrente, poupança, carteira digital, dinheiro.
- **Cartão de crédito**: tem dono; pode ser **repassado** a outro membro com **limite próprio** (ex.: cartão para a esposa com R$ 2.000). Estourar limite = alerta para usuário e admin, não bloqueio. **[Robson]**
- **Lançamento**: valor, tipo (despesa/receita/transferência), data, descrição, estabelecimento, categoria, conta ou cartão, escopo (família/individual), quem lançou, origem (manual/notificação), parcelas (cartão).
- **Conta a pagar**: descrição, valor, vencimento, recorrência (mensal etc.), status (pendente/paga), lembrete local antes do vencimento. Marcar como paga gera o lançamento.
- **Categorias**: lista padrão editável pela família.
- **Visão do mês**: entradas, saídas, por categoria, o que falta pagar — família e individual separados.
- **Mesada** (futuro): transferência recorrente responsável → dependente.
- **Saldo** **[Claude]**: toda conta tem saldo inicial; saldo atual = inicial + lançamentos confirmados. Transferência entre contas não conta como gasto nem receita.
- **Cartão e fatura (regra anti-duplicidade)** **[Claude]**: compra no cartão conta como **gasto no mês da compra** (visão de consumo). Cartão tem dia de fechamento e vencimento; a **fatura** é gerada automaticamente como conta a pagar. Pagar a fatura é **transferência** (conta → cartão), não gasto novo. Visão do mês mostra também "fatura a pagar" separada.
- **Conta a pagar × notificação** **[Claude]**: quando chega notificação de pagamento cujo valor/descrição bate com uma conta a pagar pendente próxima do vencimento, a sugestão oferece "Marcar conta X como paga" em vez de criar lançamento novo.

## 7.1 O que a planilha atual ensina

Fonte: cópia privada em `_privado/` (fora do git). 473 linhas, set/2023 → out/2028, ~10 contas/mês, só saídas.

Colunas: vencimento, nome, categoria, valor, tipo, responsável (quem paga), método (PIX, boleto, crédito, débito, dinheiro), status (pago/aberto).

Consequências no modelo **[Claude]**:
- **Categoria × favorecido**: a coluna categoria mistura "para quê" (Casa, Streaming, Carro) com "para quem" (proprietários do imóvel, bancos credores). No app são dois campos: **categoria** e **favorecido/credor**.
- **Parcelamentos/empréstimos**: empréstimos de 24 a 35 parcelas lançados um a um. App terá **parcelamento**: total, nº de parcelas, valor, credor, progresso ("12/24"), parcelas futuras geradas.
- **Recorrentes com valor variável**: contas pré-lançadas no futuro com valor 0 ("a definir") e valores que mudam com o tempo (assinaturas reajustadas). Recorrência com valor padrão editável daqui pra frente e opção "valor a definir".
- **Fatura do cartão** já é tratada como conta a pagar mensal cujo valor é preenchido no fechamento — confirma a regra da seção 7.
- **Atrasadas**: há itens "aberto" de anos atrás esquecidos. App destaca **atrasadas** e pede para pagar/descartar.
- **Listas fixas**: grafias diferentes para o mesmo valor (PIX/Pix, Itaú/Itau). Método, banco e categoria vêm de listas, não texto livre.
- **Responsável** = quem paga → campo "pago por" (membro).
- **Importação [Claude]**: script único rodado pelo Claude (não é tela do app) que importa histórico + recorrentes + parcelas em aberto, normalizando grafias e separando categoria/favorecido. Revisão do Robson antes de gravar.

## 8. Leitura de notificações bancárias **[Robson] + [Claude]**

- Módulo nativo Android (NotificationListenerService, via config plugin Expo / módulo nativo próprio). Usuário concede “Acesso a notificações” uma vez.
- Escuta **apenas os apps de banco escolhidos** pelo usuário. Bancos iniciais: **Nubank, Itaú, Mercado Pago, C6, Caixa**. Outros virão. **[Robson]**
- **Interpretação no aparelho**: texto bruto nunca sai do celular. Só o resultado (valor, tipo, estabelecimento, banco, data) vai ao servidor, criptografado.
- **Leitores por banco** como regras em `packages/shared` (JS → atualizáveis por OTA, sem novo APK). Fallback genérico: detecta “R$ x” e cria sugestão com campos em branco.
- **Coleta de amostras**: tela de diagnóstico (no aparelho, só do próprio usuário) lista notificações de bancos não reconhecidas, para o Robson copiar e o Claude escrever o leitor. Nada é enviado automaticamente.
- **Sugestões vivem no servidor** (tabela própria, cifrada), não só no aparelho. **[Claude]** Deduplicação no servidor por banco + valor + horário (janela de minutos) + conta/cartão: se dois celulares recebem a mesma notificação (conta conjunta), vira uma sugestão só.
- **Quem confirma** **[Claude]**: a sugestão vai para o usuário que recebeu a notificação; se for cartão repassado ou conta conjunta, aparece para os membros que usam aquela conta/cartão, e o primeiro que confirmar resolve para todos. Limite do cartão repassado é calculado no servidor sobre lançamentos confirmados.

**Fluxo de confirmação** — nada é lançado sozinho. **[Robson]**
1. Notificação do banco chega → app gera notificação própria: “Nova compra · R$ 47,90 · iFood”.
2. Toque → abre folha iOS pré-preenchida, tudo editável (valor, data, descrição, categoria sugerida, conta/cartão, família/individual).
3. **Um botão “Salvar”** confirma. **[Claude]** (Robson descreveu “Incluir” + “Salvar”; Claude propôs botão único por fluidez — sem contestação.) Também há “Descartar”.
4. Ignoradas ficam na lista **“A confirmar”** com contador na tab bar.
- Lançamentos confirmados: editáveis e excluíveis (exclusão lógica).

## 9. Contas, senhas e acesso **[Robson] + [Claude]**

- **Bootstrap do dev**: primeiro deploy gera **código de ativação de uso único** na VPS (visível só via SSH). Primeiro acesso da conta dev exige esse código e então define a senha. **[Claude]** (pedido do Robson: senha escolhida no primeiro acesso; o código impede sequestro.)
- Dev cria a família e o `admin_familia` (Robson) com senha temporária.
- **Todo usuário novo recebe senha temporária e precisa trocá-la no primeiro login.** **[Robson]**
- **Tela de usuários** (só `admin_familia`, na web e no app): lista membros, perfil (dados cadastrais; financeiros individuais seguem a regra de visibilidade), **“Resetar senha”** → gera senha temporária, **toque copia**, troca obrigatória no próximo login. **[Robson]**
- Senha temporária expira em **48h**; bloqueio temporário após tentativas erradas; senhas com **argon2id**. **[Claude]**
- Sessão: tokens de acesso curtos + refresh token rotativo; no app, guardados no armazenamento seguro do Android (Keystore). Desbloqueio por biometria no app (opcional). **[Claude]**

## 10. Segurança e LGPD **[Robson] + [Claude]**

- **Criptografia de campos sensíveis** na aplicação: AES-256-GCM, **chave por família** (envelope encryption: chave da família cifrada por chave-mestra que fica fora do banco, no `.env` da VPS com permissão restrita). Campos cifrados: valores, descrições, estabelecimentos, observações, dados pessoais (nome, telefone, CPF se existir).
- Busca/relatório por valor: totais calculados na API após decifrar (volume de família é pequeno). E-mail de login guardado com **hash de busca (HMAC)** + versão cifrada.
- Chave por família (e não por pessoa) porque o admin pode tornar individuais visíveis e o dev precisa dar suporte; a **privacidade entre adultos é garantida por permissão + auditoria**, não por chave. **[Claude]**
- Modelo de cifra **[Claude]**: HTTPS em trânsito + campos cifrados em repouso com a chave da família; a **API decifra** (não é ponta-a-ponta), o que permite totais, suporte do dev e visibilidade configurável.
- HTTPS obrigatório. MySQL: **não alterar configuração global** da VPS (outros sistemas usam o mesmo MySQL). O usuário MySQL do projeto é criado `@'localhost'`, com privilégios só no banco do projeto. A exposição de rede do MySQL vira pendência separada para avaliar com o Robson. **[Claude]**
- **Auditoria**: toda inclusão, edição, exclusão, reativação, login, reset de senha, mudança de permissão e **todo acesso do dev a dados de uma família** gera registro (quem, quando, o quê, antes/depois — com antes/depois cifrados).
- **Exclusão lógica em tudo**: `excluido_em`, `excluido_por`. Só o **dev reativa** (painel). **[Claude]** (proposto, não contestado)
- Logs da aplicação sem dados sensíveis. Backup diário do banco (cifrado) na VPS.
- Preparar para LGPD futura: termos/consentimento, exportar e anonimizar dados do usuário — estrutura prevista, telas depois.

## 11. Painel dev (web) **[Robson]**

- Lista de famílias e usuários; abrir qualquer registro e editar.
- Auditoria global com filtros (família, usuário, tipo de ação, período, entidade) e diff antes/depois.
- Lixeira global: ver e **reativar** excluídos.
- Ações de suporte: resetar senha de qualquer usuário, criar família/admin.

## 12. Fluxo de projeto: repo, docs, skills

- Repo `robsonsaldanha/cnt-organiza` (público). `main` protegida por fluxo: todo trabalho em branch → PR → merge pelo Claude. Commits em português, convencionais.
- `CLAUDE.md`: visão do produto, regras inegociáveis (confirmação humana, exclusão lógica, criptografia, sem segredo no repo, docs atualizados a cada mudança), stack, comandos, mapa do `docs/`, lista das skills.
- `docs/` (cérebro): `VISAO.md`, `ARQUITETURA.md`, `SEGURANCA.md`, `PERMISSOES.md`, `DESIGN-SYSTEM.md`, `modulos/financas.md`, `modulos/notificacoes-bancarias.md`, `modulos/usuarios.md`, `modulos/painel-dev.md`, `BANCO.md`, `DEPLOY.md`, `decisoes/` (ADRs), `handoffs/`, `pendencias/` (um arquivo por pendência), `superpowers/specs|plans`.
- Skills em `.claude/skills/` (prefixo `organiza-`):

| Skill | Faz |
|---|---|
| `organiza-inicio` | Sincroniza main, lê último handoff, mostra pendências e branches abertas |
| `organiza-tarefa-nova` | Atualiza main, cria branch, registra tarefa |
| `organiza-tarefa-retomar` | Lista branches pendentes, retoma com contexto |
| `organiza-tarefa-entregar` | Testa, atualiza docs, commit, PR, merge, limpa branch |
| `organiza-docs` | Confere docs × código e atualiza |
| `organiza-handoff` | Salva handoff completo em `docs/handoffs/` |
| `organiza-relatorio` | Resumo geral: sessões, entregas, pendências |
| `organiza-pendencia-nova` | Cria pendência (um arquivo) |
| `organiza-pendencia-listar` | Lista/filtra/fecha pendências |
| `organiza-banco` | Cria migração e aplica na VPS com backup |
| `organiza-deploy` | Publica na VPS e verifica |
| `organiza-decisao` | Registra ADR |
| `organiza-seguranca` | Revisão de criptografia/permissões/LGPD antes de entregar |

## 13. Ordem de entrega **[Claude]**

1. Repo, `CLAUDE.md`, `docs/`, skills.
2. Monorepo + API + banco na VPS + auth (bootstrap dev, senha temporária, troca obrigatória) + famílias/usuários/papéis + auditoria + exclusão lógica + criptografia.
3. Design system iOS (`packages/ui`) + casca do app (tabs, navegação) + web.
4. Finanças: contas/cartões, lançamentos manuais, contas a pagar com lembretes, visão do mês.
5. Leitura de notificações (módulo nativo, leitores dos 5 bancos, fluxo de confirmação) + APK.
6. Painel dev e tela de usuários completos.
7. Deploy de produção, domínio, OTA.

## 14. Deixado ao builder

Bibliotecas específicas de UI/animação (ex.: Reanimated, Gesture Handler, bottom-sheet), estrutura interna de pastas, esquema exato das tabelas, testes (unitários na API e nos leitores de notificação são obrigatórios), formato das migrações, CI no GitHub Actions.
