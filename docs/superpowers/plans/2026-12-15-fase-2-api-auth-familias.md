# Fase 2 — API, banco, criptografia, login e famílias · Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** API rodando na VPS com banco próprio, campos sensíveis cifrados, conta dev ativada por código de uso único, login com senha temporária e troca obrigatória, sessões com refresh rotativo, famílias/membros/papéis, visibilidade "A vê B" com avisos, auditoria de tudo e exclusão lógica com reativação pelo dev.

**Architecture:** `apps/api` em Fastify 5 + TypeScript. Uma fábrica `criarApp(deps)` monta rotas por módulo (`auth`, `dev`, `familias`). Persistência MySQL via Drizzle ORM (`mysql2`). Serviço de cifra (AES-256-GCM, envelope) e serviço de auditoria são injetados nas rotas; nenhuma rota fala com o banco sem passar por eles. Testes de integração usam MySQL real (CI: container; local: túnel SSH para banco de teste na VPS).

**Tech Stack:** Node 24, Fastify 5, `@fastify/rate-limit`, Drizzle ORM + drizzle-kit, `mysql2`, Zod, `@node-rs/argon2`, `jose` (JWT), `uuid` (v7), Vitest, pm2 (VPS).

**Spec:** `docs/superpowers/specs/2026-12-15-cnt-organiza-design.md` (§7, §9, §10, §11)

## Global Constraints

- **Proibido alterar qualquer configuração do MySQL da VPS.** Só criar bancos `cnt_organiza` e `cnt_organiza_teste` e usuários `cnt_organiza@'localhost'` / `cnt_organiza_teste@'localhost'` com privilégios só no próprio banco.
- Repo público: nenhum segredo, IP, e-mail real ou dado financeiro no git. `.env` só na VPS (`chmod 600`); `.env.example` com valores fictícios.
- Variáveis de ambiente (validadas por Zod ao subir; faltou → API não sobe): `DATABASE_URL`, `CHAVE_MESTRA` (32 bytes base64), `CHAVE_HMAC` (32 bytes base64), `JWT_SEGREDO` (≥32 bytes base64), `DEV_EMAIL`, `PORTA` (padrão `4100`), `HOST` (padrão `127.0.0.1`).
- Cifra: AES-256-GCM, IV 12 bytes aleatório por valor, formato binário `versao(1) | iv(12) | tag(16) | dado`. Versão atual `1`.
- Chave da família: 32 bytes aleatórios, guardada **embrulhada** pela chave-mestra em `familia.chave_cifrada`. Dados do usuário (nome, e-mail) usam a **chave do sistema**: derivada da chave-mestra com HKDF-SHA256, `info = "cnt-organiza/sistema/v1"`.
- E-mail: normalizado (`trim().toLowerCase()`), buscado por `email_hash = HMAC-SHA256(CHAVE_HMAC, normalizado)`, guardado também cifrado.
- Senhas: argon2id (`memoryCost 19456`, `timeCost 2`, `parallelism 1`). Senha nova: mínimo **10** caracteres. Senha temporária: **12** caracteres do alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789`, expira em **48h**, troca obrigatória.
- Login: 5 falhas seguidas → conta bloqueada **15 min**. Rate limit global de `/api/auth/*` e `/api/dev/ativar`: 10 req/min por IP.
- Sessão: JWT de acesso HS256 **15 min** (`sub`, `dev`, `trocaSenha`); refresh token opaco 32 bytes, guardado como SHA-256, validade **30 dias**, **rotativo**; reuso de refresh já usado → revoga **todas** as sessões do usuário.
- Código de ativação dev: **12 caracteres** do alfabeto da senha temporária, mostrado como `XXXX-XXXX-XXXX`, guardado como SHA-256, expira em **24h**, uso único.
- IDs: UUID v7 em `CHAR(36)`.
- Toda tabela de domínio: `criado_em`, `criado_por`, `atualizado_em`, `atualizado_por`, `excluido_em`, `excluido_por`. Nenhum `DELETE` de domínio.
- Toda escrita e todo acesso do dev a dados de família gera linha em `auditoria` (antes/depois cifrados com a chave da família ou do sistema).
- Respostas de erro: `{ erro: { codigo: string, mensagem: string } }` em português. Códigos usados: `nao_autenticado` 401, `troca_senha_obrigatoria` 403, `proibido` 403, `nao_encontrado` 404, `dados_invalidos` 400, `credenciais_invalidas` 401, `conta_bloqueada` 423, `senha_expirada` 401, `codigo_invalido` 400, `conflito` 409.
- Logs: nunca corpo de requisição, e-mail, senha, token ou valores. `logger.redact` cobre `req.headers.authorization` e `req.body`.
- VPS: alias SSH `cnt-vps`; projeto em `/var/www/cnt-organiza`; API em `127.0.0.1:4100` sob pm2 (nome `cnt-organiza-api`). Exposição pública (nginx + domínio) fica para a Fase 7.

## Review Focus

1. **Admin da família A acessando família B** (`/api/familias/<B>/...`) → 403 `proibido`. Teste: Task 8 `nega acesso a outra família`.
2. **Usuário com senha temporária chamando qualquer rota além de trocar senha/sair/eu** → 403 `troca_senha_obrigatoria`. Teste: Task 7 `bloqueia rotas até trocar senha`.
3. **Refresh token roubado e reusado** → todas as sessões revogadas, inclusive a legítima. Teste: Task 7 `reuso de refresh revoga todas as sessões`.
4. **E-mail com maiúsculas/espaços** (`" Robson@Exemplo.com "`) entra na mesma conta e não permite duplicar membro. Teste: Task 7 `login ignora caixa e espaços` e Task 8 `não duplica membro por variação de e-mail`.
5. **Código de ativação reusado ou adivinhado** → segundo uso falha; expira em 24h; tentativas limitadas. Teste: Task 6 `código só vale uma vez` e `código expirado é recusado`.

---

### Task 1: Base da API, config e checagem de tipos

**Files:**
- Create: `apps/api/src/config.ts`, `apps/api/src/app.ts`, `apps/api/src/erros.ts`, `apps/api/src/servidor.ts`, `apps/api/vitest.config.ts`, `apps/api/.env.example`, `apps/api/test/saude.test.ts`, `apps/api/test/config.test.ts`
- Modify: `apps/api/package.json` (deps + scripts `dev`, `build`, `start`, `typecheck`), `apps/api/src/index.ts`, `package.json` raiz (script `typecheck` = `npm run typecheck --workspaces --if-present`; `lint` passa a incluir typecheck), `.github/workflows/ci.yml` (passo `npm run typecheck`), `packages/shared/package.json` (script `typecheck`)
- Delete: `apps/api/test/smoke.test.ts`

**Interfaces:**
- Produces: `carregarConfig(env: NodeJS.ProcessEnv): Config` (lança `Error` listando variáveis faltando/inválidas); `type Config = { databaseUrl; chaveMestra: Buffer; chaveHmac: Buffer; jwtSegredo: Buffer; devEmail: string; porta: number; host: string }`; `criarApp(deps: Deps): FastifyInstance`; `type Deps = { config: Config; db: Db }` (Db vem da Task 4; até lá `db?: Db`); `class ErroApi extends Error { constructor(status: number, codigo: string, mensagem: string) }` com error handler que serializa no formato de Global Constraints.

- [ ] **Step 1: Testes.** `config.test.ts`: `recusa config sem CHAVE_MESTRA` (mensagem contém `CHAVE_MESTRA`); `recusa CHAVE_MESTRA com tamanho errado` (base64 de 16 bytes → erro); `aplica padrões de PORTA e HOST` (4100, `127.0.0.1`). `saude.test.ts`: `GET /api/saude responde 200 { ok: true }` via `app.inject`; `rota inexistente responde 404 { erro: { codigo: "nao_encontrado" } }`.
- [ ] **Step 2:** `npm test -w apps/api` → FAIL (módulos não existem).
- [ ] **Step 3:** Implementar. `servidor.ts` = entrypoint (`carregarConfig(process.env)` → `criarApp` → `listen`). Fastify com `logger.redact` de Global Constraints.
- [ ] **Step 4:** `npm test -w apps/api && npm run typecheck && npm run lint` → PASS.
- [ ] **Step 5:** Commit `feat(api): base Fastify, config validada e checagem de tipos no CI`.

### Task 2: Serviço de cifra

**Files:** Create `apps/api/src/seguranca/cifra.ts`, `apps/api/test/cifra.test.ts`

**Interfaces:**
- Produces: `cifrar(chave: Buffer, texto: string): Buffer`; `decifrar(chave: Buffer, dado: Buffer): string` (lança `ErroCifra` se tag/versão inválida); `gerarChave(): Buffer` (32 bytes); `embrulharChave(mestra: Buffer, chave: Buffer): Buffer` e `desembrulharChave(mestra: Buffer, embrulhada: Buffer): Buffer` (mesmo formato de `cifrar`, sobre bytes); `chaveDoSistema(mestra: Buffer): Buffer` (HKDF de Global Constraints); `hashEmail(chaveHmac: Buffer, email: string): string` (hex, normaliza antes); `normalizarEmail(email: string): string`; `cifrarJson`/`decifrarJson` (para antes/depois da auditoria).

- [ ] **Step 1: Testes.** `ida e volta preserva texto com acentos e emoji`; `dois cifrados do mesmo texto são diferentes` (IV aleatório); `decifrar com chave errada lança ErroCifra`; `dado adulterado (1 byte do meio trocado) lança ErroCifra`; `primeiro byte é a versão 1`; `embrulhar/desembrulhar devolve a mesma chave`; `chaveDoSistema é determinística e tem 32 bytes`; `hashEmail ignora caixa e espaços` (`" A@B.com "` = `"a@b.com"`).
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar com `node:crypto` (`createCipheriv('aes-256-gcm')`, `hkdfSync`, `createHmac`).
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat(api): serviço de cifra AES-256-GCM com envelope e hash de e-mail`.

### Task 3: Senhas e códigos

**Files:** Create `apps/api/src/seguranca/senhas.ts`, `apps/api/test/senhas.test.ts`

**Interfaces:**
- Produces: `hashSenha(senha: string): Promise<string>`; `verificarSenha(hash: string, senha: string): Promise<boolean>`; `gerarSenhaTemporaria(): string`; `gerarCodigoAtivacao(): string` (formato `XXXX-XXXX-XXXX`); `hashToken(valor: string): string` (SHA-256 hex; para refresh e código, este normalizado sem `-` e em maiúsculas); `validarSenhaNova(senha: string): void` (lança `ErroApi(400,'dados_invalidos', …)` se < 10).

- [ ] **Step 1: Testes.** `hash argon2id verifica a senha certa e recusa a errada`; `hash começa com $argon2id$`; `senha temporária tem 12 caracteres só do alfabeto permitido`; `100 senhas temporárias são todas diferentes`; `código de ativação casa /^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/` e só usa o alfabeto; `validarSenhaNova recusa 9 caracteres e aceita 10`.
- [ ] **Step 2–4:** FAIL → implementar (`@node-rs/argon2`, `crypto.randomInt` para sortear do alfabeto) → PASS.
- [ ] **Step 5:** Commit `feat(api): hash de senha argon2id, senha temporária e código de ativação`.

### Task 4: Banco — schema, migrações, banco de teste, CI

**Files:**
- Create: `apps/api/drizzle.config.ts`, `apps/api/src/db/cliente.ts`, `apps/api/src/db/schema.ts`, `apps/api/drizzle/` (migração gerada), `apps/api/test/apoio/banco.ts`, `apps/api/test/schema.test.ts`, `scripts/tunel-banco.sh`
- Modify: `apps/api/package.json` (scripts `db:generate`, `db:migrate`), `.github/workflows/ci.yml` (service `mysql:8.0`, `DATABASE_URL_TESTE`), `docs/BANCO.md`

**Tabelas** (colunas comuns de Global Constraints omitidas onde é "de domínio"):

| Tabela | Colunas |
|---|---|
| `usuario` (domínio) | `id`, `email_hash` UNIQUE, `email_cifrado`, `nome_cifrado`, `senha_hash`, `senha_temporaria` bool, `senha_expira_em` null, `e_dev` bool, `falhas_login` int, `bloqueado_ate` null |
| `familia` (domínio) | `id`, `nome_cifrado`, `chave_cifrada` |
| `membro` (domínio) | `id`, `familia_id`, `usuario_id`, `papel` enum(`admin_familia`,`adulto`,`dependente`), `responsavel_id` null; UNIQUE(`familia_id`,`usuario_id`) |
| `visibilidade` (domínio) | `id`, `familia_id`, `quem_ve_id`, `quem_e_visto_id` (ids de `membro`); UNIQUE(familia, quem_ve, quem_e_visto) |
| `aviso` (domínio) | `id`, `familia_id` null, `usuario_id`, `tipo`, `texto_cifrado`, `lido_em` null |
| `sessao` | `id`, `usuario_id`, `refresh_hash` UNIQUE, `expira_em`, `usado_em` null, `revogado_em` null, `criado_em` |
| `ativacao_dev` | `id`, `codigo_hash` UNIQUE, `expira_em`, `usado_em` null, `criado_em` |
| `auditoria` | `id`, `quando`, `usuario_id` null, `familia_id` null, `acao` (`incluir`,`editar`,`excluir`,`reativar`,`login`,`login_falhou`,`trocar_senha`,`resetar_senha`,`visibilidade`,`acesso_dev`,`ativar_dev`), `entidade`, `entidade_id` null, `antes_cifrado` null, `depois_cifrado` null, `ip_hash` null |

- [ ] **Step 1: Apoio de teste.** `test/apoio/banco.ts`: `bancoDeTeste(): Promise<{ db: Db; limpar(): Promise<void>; fechar(): Promise<void> }>` — usa `DATABASE_URL_TESTE`; **recusa** rodar se o nome do banco não terminar em `_teste`; aplica migrações uma vez; `limpar` faz `TRUNCATE` de todas as tabelas (só permitido no banco `_teste`). Sem `DATABASE_URL_TESTE` → testes de integração falham com mensagem "rode scripts/tunel-banco.sh ou defina DATABASE_URL_TESTE".
- [ ] **Step 2: Teste.** `schema.test.ts`: `migrações criam todas as tabelas` (consulta `information_schema.tables` e compara com as 8); `email_hash é único` (segundo insert com mesmo hash → erro de duplicidade).
- [ ] **Step 3:** Rodar → FAIL.
- [ ] **Step 4:** `schema.ts` (Drizzle `mysqlTable`), `cliente.ts` (`criarDb(url: string): { db: Db; fechar(): Promise<void> }`), `npm run db:generate -w apps/api`. Ler o SQL gerado.
- [ ] **Step 5: Banco de teste na VPS** (skill `organiza-banco`, sem alterar config do MySQL): `sudo mysql` → `CREATE DATABASE cnt_organiza_teste CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci; CREATE USER 'cnt_organiza_teste'@'localhost' IDENTIFIED BY '<aleatória>'; GRANT ALL ON cnt_organiza_teste.* TO 'cnt_organiza_teste'@'localhost';`. Senha guardada em `_privado/contas.txt` e no `.env.teste` local (ignorado).
- [ ] **Step 6:** `scripts/tunel-banco.sh`: `ssh -N -L 3307:127.0.0.1:3306 cnt-vps`. Local: `DATABASE_URL_TESTE=mysql://cnt_organiza_teste:<senha>@127.0.0.1:3307/cnt_organiza_teste`. `vitest.config.ts` carrega `.env.teste` se existir.
- [ ] **Step 7:** Rodar (túnel aberto) → PASS. CI: service `mysql:8.0` com `MYSQL_DATABASE=cnt_organiza_teste`, health check, `DATABASE_URL_TESTE` apontando para ele.
- [ ] **Step 8:** `docs/BANCO.md`: tabelas, banco de teste, túnel, histórico (migração 0000). Commit `feat(api): schema do banco, migrações e banco de teste`.

### Task 5: Auditoria, contexto de requisição e exclusão lógica

**Files:** Create `apps/api/src/auditoria.ts`, `apps/api/src/contexto.ts`, `apps/api/src/chaves.ts`, `apps/api/test/auditoria.test.ts`

**Interfaces:**
- Produces: `registrarAuditoria(tx: Db, e: { usuarioId?: string; familiaId?: string; acao: AcaoAuditoria; entidade: string; entidadeId?: string; antes?: unknown; depois?: unknown; ip?: string }, chave: Buffer): Promise<void>` (cifra antes/depois com `cifrarJson`; `ip_hash` = HMAC do IP); `chaveDaFamilia(db: Db, mestra: Buffer, familiaId: string): Promise<Buffer>` (com cache em memória por processo); `naoExcluido(tabela)` = condição Drizzle `isNull(tabela.excluidoEm)`; `excluirLogico(tx, tabela, id, usuarioId)` e `reativar(tx, tabela, id, usuarioId)` (ambos auditam).

- [ ] **Step 1: Testes.** `auditoria grava antes/depois cifrados e legíveis com a chave certa`; `auditoria não contém o texto em claro` (busca o nome no binário → não acha); `excluirLogico preenche excluido_em/por e linha continua no banco`; `naoExcluido esconde a linha excluída`; `reativar limpa excluido_em e audita reativar`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Commit `feat(api): auditoria cifrada e exclusão lógica`.

### Task 6: Ativação da conta dev

**Files:** Create `apps/api/src/modulos/dev/ativacao.ts`, `apps/api/src/cli/gerar-ativacao.ts`, `apps/api/test/ativacao.test.ts`; Modify `apps/api/package.json` (script `dev:gerar-ativacao`)

**Interfaces:**
- Produces: `gerarAtivacao(db: Db): Promise<string>` (devolve o código em claro uma única vez; grava hash); `POST /api/dev/ativar` body `{ codigo: string, senha: string }` → cria usuário dev com e-mail `config.devEmail` (se não existe) ou redefine a senha dele; responde 201 `{ ok: true }`. Erros: código inexistente/usado/expirado → 400 `codigo_invalido` (mesma mensagem nos três casos).
- CLI: `npm run dev:gerar-ativacao -w apps/api` imprime só o código.

- [ ] **Step 1: Testes.** `ativa dev com código válido e senha forte`; `código só vale uma vez`; `código expirado é recusado` (expira_em no passado); `código aceita minúsculas e sem hífen`; `senha curta é recusada e não consome o código`; `ativação é auditada (ativar_dev) sem o código no registro`; `11ª tentativa no mesmo minuto responde 429`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Commit `feat(api): ativação da conta dev por código de uso único`.

### Task 7: Login, sessões e troca de senha

**Files:** Create `apps/api/src/modulos/auth/{rotas.ts,tokens.ts,guarda.ts}`, `apps/api/test/auth.test.ts`

**Interfaces:**
- Produces:
  - `POST /api/auth/login` `{ email, senha }` → 200 `{ acesso: string, refresh: string, trocaSenha: boolean }`.
  - `POST /api/auth/renovar` `{ refresh }` → 200 `{ acesso, refresh }` (o antigo vira `usado_em`).
  - `POST /api/auth/sair` `{ refresh }` → 204 (revoga).
  - `POST /api/auth/trocar-senha` `{ senhaAtual, senhaNova }` (autenticado) → 200 `{ acesso, refresh }`; limpa `senha_temporaria`/`senha_expira_em`; revoga outras sessões.
  - `GET /api/eu` → `{ id, nome, email, eDev, trocaSenha, familias: [{ id, nome, papel }] }`.
  - `guarda(opcoes?: { permitirTrocaSenha?: boolean; somenteDev?: boolean })`: preHandler que valida JWT e põe `req.usuario = { id, eDev, trocaSenha }`; se `trocaSenha` e rota não permite → 403 `troca_senha_obrigatoria`.
- Regras de Global Constraints: bloqueio 5/15min, temporária 48h (`senha_expirada`), mensagens de credencial idênticas para e-mail inexistente e senha errada.

- [ ] **Step 1: Testes.** `login com senha certa devolve tokens`; `login ignora caixa e espaços`; `e-mail inexistente e senha errada dão a mesma resposta 401`; `5 falhas bloqueiam por 15 minutos (423) e login certo depois do prazo funciona` (controlar relógio com `vi.setSystemTime`); `senha temporária expirada responde senha_expirada`; `bloqueia rotas até trocar senha` (GET `/api/familias/x/membros` com token `trocaSenha` → 403 `troca_senha_obrigatoria`; `/api/eu` → 200); `trocar senha exige senha atual correta`; `renovar gira o refresh`; `reuso de refresh revoga todas as sessões`; `sair revoga o refresh`; `token expirado responde 401 nao_autenticado`; `login e falha de login são auditados sem senha`.
- [ ] **Step 2–4:** FAIL → implementar (`jose` `SignJWT`/`jwtVerify` HS256) → PASS.
- [ ] **Step 5:** Commit `feat(api): login, sessões com refresh rotativo e troca obrigatória de senha`.

### Task 8: Famílias e membros

**Files:** Create `apps/api/src/modulos/familias/{rotas.ts,servico.ts,acesso.ts}`, `apps/api/src/modulos/dev/familias.ts`, `apps/api/test/familias.test.ts`

**Interfaces:**
- Produces:
  - `POST /api/dev/familias` (só dev) `{ nome, admin: { nome, email } }` → 201 `{ familiaId, adminId, senhaTemporaria }`. Gera chave da família.
  - `GET /api/familias/:fid/membros` (admin da família ou dev) → `[{ id (membro), usuarioId, nome, email, papel, senhaTemporaria: boolean, excluido: false }]`.
  - `POST /api/familias/:fid/membros` (admin) `{ nome, email, papel: 'adulto'|'admin_familia' }` → 201 `{ membroId, senhaTemporaria }`. E-mail já cadastrado → 409 `conflito`.
  - `POST /api/familias/:fid/membros/:mid/resetar-senha` (admin ou dev) → 200 `{ senhaTemporaria }`; revoga sessões do usuário.
  - `DELETE /api/familias/:fid/membros/:mid` (admin) → 204, exclusão lógica; admin não exclui a si mesmo (409).
  - `acessoFamilia(req, fid, papelMinimo: 'membro'|'admin_familia'): Promise<{ membroId?: string; viaDev: boolean }>` — dev passa sempre e **audita `acesso_dev`**; outros precisam ser membro não excluído com o papel exigido; senão 403 `proibido` (família inexistente também 403, não 404).
- Papel `dependente` existe no enum mas **não** é aceito nas rotas nesta fase (400).

- [ ] **Step 1: Testes.** `dev cria família com admin e senha temporária`; `não-dev não cria família (403)`; `admin cadastra adulto e recebe senha temporária`; `não duplica membro por variação de e-mail` (409); `nega acesso a outra família` (admin A → família B: 403 em listar, cadastrar, resetar, excluir); `adulto não cadastra membro (403)`; `resetar senha gera temporária nova, marca troca obrigatória e derruba sessões`; `excluir membro é lógico e ele some da lista`; `admin não exclui a si mesmo`; `acesso do dev a família é auditado como acesso_dev`; `nome e e-mail ficam cifrados no banco` (SELECT bruto não contém o texto).
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Commit `feat(api): famílias, membros, reset de senha e acesso por papel`.

### Task 9: Visibilidade "A vê B" e avisos

**Files:** Create `apps/api/src/modulos/familias/visibilidade.ts`, `apps/api/src/modulos/avisos/rotas.ts`, `apps/api/test/visibilidade.test.ts`

**Interfaces:**
- Produces:
  - `podeVer(db: Db, familiaId: string, quemVeMembroId: string, quemEVistoMembroId: string): Promise<boolean>` — `true` se iguais, se existe linha ativa em `visibilidade`, ou se o visto é `dependente` e quem vê é seu `responsavel_id`. **Esta é a função que a Fase 4 usará em toda leitura de dado individual.**
  - `GET /api/familias/:fid/visibilidade` (admin) → `[{ quemVe, quemEVisto }]`.
  - `PUT /api/familias/:fid/visibilidade` (admin) `{ quemVe, quemEVisto, permitido: boolean }` → 200. Liga = insere (ou reativa); desliga = exclusão lógica. Audita `visibilidade`. Cria `aviso` para **quem é visto**: "Seus gastos individuais agora estão visíveis para <nome>" / "...deixaram de estar visíveis para <nome>".
  - `GET /api/avisos` → avisos do usuário, mais recentes primeiro; `POST /api/avisos/:id/lido` → 204.

- [ ] **Step 1: Testes.** `por padrão adulto não vê individuais de outro adulto`; `admin liga A vê B e podeVer passa a ser true só nessa direção`; `desligar volta a false e linha continua no banco (excluída)`; `ligar de novo reativa`; `pessoa vista recebe aviso ao ligar e ao desligar`; `mudança de visibilidade é auditada`; `adulto não altera visibilidade (403)`; `membros de outra família são recusados (400 dados_invalidos)`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Commit `feat(api): visibilidade A vê B com avisos`.

### Task 10: Rotas mínimas do dev (auditoria e lixeira)

**Files:** Create `apps/api/src/modulos/dev/{auditoria.ts,lixeira.ts}`, `apps/api/test/dev.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/dev/auditoria?familiaId&usuarioId&acao&desde&ate&pagina` (só dev; 50 por página, mais recente primeiro) → `{ itens: [{ id, quando, usuarioId, familiaId, acao, entidade, entidadeId, antes, depois }], pagina, temMais }` com antes/depois **decifrados**.
  - `POST /api/dev/reativar` `{ entidade: 'membro'|'visibilidade'|'usuario', id }` (só dev) → 200; usa `reativar` da Task 5.
  - Telas completas ficam para a Fase 6.

- [ ] **Step 1: Testes.** `não-dev recebe 403 em auditoria e reativar`; `auditoria filtra por família e ação e devolve antes/depois legíveis`; `paginação de 50 com temMais`; `dev reativa membro excluído e ele volta à lista`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Commit `feat(api): auditoria e reativação para a conta dev`.

### Task 11: Deploy na VPS e docs

**Files:** Create `apps/api/ecosystem.config.cjs` (pm2, nome `cnt-organiza-api`, `node dist/servidor.js`), Modify `docs/DEPLOY.md`, `docs/SEGURANCA.md`, `docs/PERMISSOES.md`, `docs/modulos/usuarios.md`, `docs/modulos/painel-dev.md`, `docs/ARQUITETURA.md`, `docs/VISAO.md` (Base → implementada), `.claude/skills/organiza-deploy/SKILL.md` e `organiza-banco/SKILL.md` (caminhos e comandos reais).

- [ ] **Step 1: Banco de produção** (sem alterar config do MySQL): `CREATE DATABASE cnt_organiza …; CREATE USER 'cnt_organiza'@'localhost' …; GRANT ALL ON cnt_organiza.* …`.
- [ ] **Step 2: Código na VPS:** `git clone` em `/var/www/cnt-organiza`; `.env` em `apps/api/.env` com chaves geradas na própria VPS (`openssl rand -base64 32`), `chmod 600`; cópia das chaves em `_privado/` **não** (só na VPS) — registrar onde estão.
- [ ] **Step 3:** `npm ci && npm run build -w apps/api && npm run db:migrate -w apps/api`.
- [ ] **Step 4:** `pm2 start apps/api/ecosystem.config.cjs && pm2 save`.
- [ ] **Step 5: Backup diário:** script `scripts/backup-banco.sh` (versionado, sem segredos: lê `BACKUP_PASS` e credenciais do `.env` da VPS) — `mysqldump --single-transaction cnt_organiza | gzip | openssl enc -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASS` em `~/backups/organiza/AAAAMMDD.sql.gz.enc`, mantém 30 dias; agendado no `crontab` do usuário `robson` às 03:30. Rodar uma vez à mão e conferir arquivo > 0 bytes e restauração num banco temporário `cnt_organiza_restore_teste` (apagado depois).
- [ ] **Step 6: Verificar:** na VPS `curl -fsS http://127.0.0.1:4100/api/saude` → `{"ok":true}`; `pm2 logs cnt-organiza-api --lines 20` sem erro; porta 4100 **não** acessível de fora (teste de conexão externa recusado).
- [ ] **Step 7: Código de ativação:** `npm run dev:gerar-ativacao -w apps/api` na VPS; entregar ao Robson **só pelo chat**, nunca em arquivo do repo. (Ativação de fato acontece quando houver tela — Fase 3; até lá pode ser feita por `curl` via túnel.)
- [ ] **Step 8:** Atualizar docs listados (estado "implementado" onde couber; comandos reais). `npm run verificar`.
- [ ] **Step 9:** Commit `docs: deploy da API na VPS e docs da Fase 2`.

### Task 12: Entrega

- [ ] **Step 1:** Revisão final independente da branch (focando Review Focus e `organiza-seguranca`).
- [ ] **Step 2:** `organiza-tarefa-entregar` (PR, CI verde, merge).
- [ ] **Step 3:** `organiza-handoff`.
