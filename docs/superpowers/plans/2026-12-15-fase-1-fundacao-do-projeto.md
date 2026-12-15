# Fase 1 — Fundação do Projeto · Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repo `cnt-organiza` publicado no GitHub com `CLAUDE.md`, `docs/` (cérebro), as 13 skills `organiza-*`, esqueleto do monorepo (npm workspaces + TypeScript + Vitest) e CI verde.

**Architecture:** Monorepo npm workspaces: `apps/api`, `apps/mobile`, `packages/ui`, `packages/shared` (só esqueletos nesta fase — o código real vem nas Fases 2+). Skills em `.claude/skills/<nome>/SKILL.md`, versionadas no repo. Docs em português.

**Tech Stack:** Node 24, npm workspaces (decisão [Claude]: npm em vez de pnpm — já instalado, Expo suporta bem), TypeScript 5, Vitest, ESLint + Prettier, GitHub Actions, `gh` CLI.

**Spec:** `docs/superpowers/specs/2026-12-15-cnt-organiza-design.md`

## Planos seguintes (um por fase, escritos ao terminar a anterior)

2. API + banco na VPS + criptografia + auth (bootstrap dev, senha temporária) + famílias/papéis/visibilidade + auditoria + exclusão lógica.
3. Design system iOS (`packages/ui`) + casca do app Expo (tabs, navegação, login) + web.
4. Finanças (contas, cartões/faturas, lançamentos, contas a pagar, recorrência, parcelamento, visão do mês) + importação da planilha.
5. Notificações bancárias (módulo nativo, leitores dos 5 bancos, sugestões, confirmação) + APK.
6. Painel dev e tela de usuários completos.
7. Deploy de produção, domínio, OTA.

## Global Constraints

- Repo **público**: nenhum segredo, `.env`, chave, senha, dado financeiro ou a pasta `_privado/` versionados. `.gitignore` cobre `_privado/`, `.env*` (exceto `.env.example`), `*.keystore`, `*.jks`, `node_modules/`, `dist/`, `.expo/`.
- Idioma: docs, skills, mensagens de commit e textos de UI em **português do Brasil**. Identificadores de código em português quando forem de domínio (`familia`, `lancamento`), inglês quando forem técnicos (`config`, `handler`).
- Commits convencionais em português (`feat:`, `fix:`, `docs:`, `chore:`), terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Fluxo git: nada direto na `main` depois do commit inicial; branch → PR → merge (squash) pelo Claude, sem pedir autorização ao Robson.
- Toda mudança de comportamento atualiza o doc correspondente em `docs/` no mesmo PR.
- Prefixo de skills: `organiza-`.

## Review Focus

1. **Segredo vazando para o repo público** — `git status` após criar `_privado/` ou `.env` não pode listá-los. Teste: Task 1 Step 4.
2. **Skill rodada em outro computador sem o repo atualizado** — `organiza-inicio` deve fazer `git fetch` e avisar se a `main` local está atrás. Coberto no texto da skill (Task 3).
3. **Skill de entrega com árvore suja ou testes falhando** — `organiza-tarefa-entregar` precisa parar se `npm test` falhar ou se houver arquivos não relacionados. Coberto no texto da skill (Task 3).
4. **Pendência/handoff com nome duplicado** — nomes de arquivo com data+hora+slug (`AAAA-MM-DD-HHMM-slug.md`). Coberto nos templates (Task 2).
5. **CI quebrando em workspace vazio** — `npm test` na raiz precisa passar com esqueletos. Teste: Task 4 Step 3.

---

### Task 1: Repositório e higiene

**Files:**
- Create: `.gitignore`, `README.md`, `.editorconfig`, `.gitattributes` (`* text=auto eol=lf`)
- Keep: `docs/superpowers/specs/…`, `docs/superpowers/plans/…`

- [x] **Step 1:** `git init -b main` em `D:\organiza`.
- [x] **Step 2:** Escrever `.gitignore` com as entradas de Global Constraints.
- [x] **Step 3:** `README.md` curto: o que é, link para `CLAUDE.md` e `docs/`.
- [x] **Step 4: Verificar que nada privado entra.** Run: `git add -A && git status --porcelain`. Expected: nenhuma linha contendo `_privado` ou `.xlsx`.
- [x] **Step 5:** Commit inicial `chore: estrutura inicial do repositório e design aprovado`.
- [x] **Step 6:** `gh repo create robsonsaldanha/cnt-organiza --public --source . --push --description "Organização pessoal e familiar: finanças, rotinas e tarefas"`. Expected: URL do repo; `gh repo view` resolve.
- [x] **Step 7:** Daqui em diante, trabalho na branch `chore/fundacao`.

### Task 2: CLAUDE.md e docs (cérebro)

**Files (Create):**
- `CLAUDE.md` — visão em 5 linhas; **regras inegociáveis** (confirmação humana de lançamentos; exclusão lógica; criptografia de campos sensíveis; nada de segredo no repo; docs atualizados no mesmo PR; fluxo git pelo Claude); stack; comandos (`npm install`, `npm test`, `npm run lint`); mapa de `docs/`; tabela das skills; VPS (`ssh cnt-vps`, banco exclusivo do projeto); como trabalhar em outro computador (`organiza-inicio`).
- `docs/README.md` — índice do cérebro e regra "qual doc atualizar quando".
- `docs/VISAO.md` — produto, público, módulos, não-objetivos (do spec §1–2).
- `docs/ARQUITETURA.md` — monorepo, apps, pacotes, VPS, fluxo de requisição (spec §5).
- `docs/SEGURANCA.md` — cifra, chaves, senhas, sessões, auditoria, LGPD (spec §9–10).
- `docs/PERMISSOES.md` — papéis, visibilidade "A vê B", regras de dependente (spec §7).
- `docs/DESIGN-SYSTEM.md` — princípios iOS, tokens do `cnt-front-end`, componentes previstos (spec §6).
- `docs/BANCO.md` — convenções (exclusão lógica `excluido_em/excluido_por`, colunas cifradas `*_cifrado`, auditoria), migrações (preenchido na Fase 2).
- `docs/DEPLOY.md` — VPS, nginx, systemd, OTA (esqueleto; preenchido na Fase 7).
- `docs/FLUXO-DE-TRABALHO.md` — branches (`feat/`, `fix/`, `docs/`, `chore/`), commits, PR, merge, quando usar cada skill.
- `docs/modulos/financas.md`, `docs/modulos/notificacoes-bancarias.md`, `docs/modulos/usuarios.md`, `docs/modulos/painel-dev.md` — regras de negócio de cada módulo copiadas do spec (§7, §7.1, §8, §9, §11), com seção "Estado: planejado".
- `docs/decisoes/README.md` + `docs/decisoes/0001-app-nativo-expo.md`, `0002-chave-por-familia.md`, `0003-npm-workspaces.md` (formato ADR: contexto, decisão, consequências, quem decidiu).
- `docs/handoffs/README.md` + `docs/handoffs/_modelo.md`.
- `docs/pendencias/README.md` + `docs/pendencias/_modelo.md` (frontmatter: `titulo`, `status: aberta|em-andamento|fechada`, `prioridade: alta|media|baixa`, `criada`, `modulo`, `branch`).
- `docs/pendencias/2026-12-15-1200-revisar-exposicao-mysql.md` — pendência real: revisar exposição de rede do MySQL (detalhes em `_privado/`).
- `docs/sessoes/README.md` — log curto por sessão (usado pelo relatório).

- [x] **Step 1:** Escrever os arquivos acima. Conteúdo derivado do spec — não duplicar o spec inteiro; cada doc linka a seção do spec de origem.
- [x] **Step 2: Verificar links.** Run: `node scripts/verificar-links.mjs` (criar: varre `*.md`, checa que links relativos apontam para arquivos existentes, sai com código 1 listando os quebrados). Expected: `0 links quebrados`.
- [x] **Step 3:** Commit `docs: CLAUDE.md e cérebro do projeto em docs/`.

### Task 3: Skills `organiza-*`

**Files (Create):** `.claude/skills/<nome>/SKILL.md` para cada skill. Frontmatter: `name`, `description` (em português, começando por "Use quando…", citando as frases que o Robson diria). Corpo: passos numerados com os comandos exatos, o que verificar, e qual doc atualizar.

| Skill | Passos-chave que o texto deve conter |
|---|---|
| `organiza-inicio` | `git fetch`; avisar se main local atrás/à frente; ler último arquivo de `docs/handoffs/`; listar pendências abertas; listar branches locais/remotas não mergeadas; resumir em ≤10 linhas |
| `organiza-tarefa-nova` | árvore limpa? senão parar e perguntar; `git switch main && git pull --ff-only`; nome da branch `<tipo>/<slug>`; criar; registrar tarefa em `docs/sessoes/` |
| `organiza-tarefa-retomar` | listar branches não mergeadas com último commit e data; trocar; `git merge origin/main` (ou rebase se não publicada); ler handoff ligado à branch |
| `organiza-tarefa-entregar` | `npm run lint && npm test` — falhou, para; checar docs afetados (rodar `organiza-docs`); `organiza-seguranca` se mexeu em auth/cifra/permissões/banco; commit; push; `gh pr create` com resumo; `gh pr merge --squash --delete-branch`; voltar à main atualizada |
| `organiza-docs` | `git diff main...HEAD --stat`; mapear arquivos alterados → docs (tabela de `docs/README.md`); atualizar; rodar verificador de links |
| `organiza-handoff` | criar `docs/handoffs/AAAA-MM-DD-HHMM-<slug>.md` com: objetivo, estado, branch, arquivos tocados, decisões, tentativas que falharam, próximos passos, pendências criadas; commit na branch atual |
| `organiza-relatorio` | ler `docs/sessoes/`, `docs/handoffs/`, `docs/pendencias/`, `git log --since`, PRs (`gh pr list --state all`); produzir relatório: entregue, em andamento, pendências por prioridade, próximos passos |
| `organiza-pendencia-nova` | criar `docs/pendencias/AAAA-MM-DD-HHMM-<slug>.md` a partir de `_modelo.md`; commit |
| `organiza-pendencia-listar` | listar por status/prioridade/módulo (lendo frontmatter); permitir fechar (status `fechada` + data + como resolveu) |
| `organiza-banco` | criar migração nova (Fase 2 define ferramenta); backup do banco na VPS antes (`mysqldump` cifrado em `~/backups/organiza/`); aplicar; atualizar `docs/BANCO.md` |
| `organiza-deploy` | checar main verde no CI; `ssh cnt-vps`; pull, build, migrar, reiniciar serviço; health check `GET /api/saude` → 200; registrar em `docs/DEPLOY.md` |
| `organiza-decisao` | criar `docs/decisoes/NNNN-<slug>.md` (próximo número), formato ADR; linkar no `docs/decisoes/README.md` |
| `organiza-seguranca` | checklist: segredos no diff (`git diff | grep -iE "senha|secret|key|token"`), campos sensíveis cifrados, permissões checadas na API, auditoria registrada, exclusão lógica, logs sem dado sensível |

- [x] **Step 1:** Escrever os 13 `SKILL.md`.
- [x] **Step 2: Verificar frontmatter.** Run: `node scripts/verificar-skills.mjs` (criar: para cada `.claude/skills/*/SKILL.md`, exige `name` igual ao nome da pasta, prefixo `organiza-`, `description` não vazia). Expected: `13 skills válidas`.
- [x] **Step 3:** Commit `feat: skills organiza-* para o fluxo do projeto`.

### Task 4: Esqueleto do monorepo + CI

**Files:**
- Create: `package.json` (raiz, `private: true`, `workspaces: ["apps/*","packages/*"]`, scripts `test`, `lint`, `format`, `verificar` = links + skills), `tsconfig.base.json` (strict), `eslint.config.mjs`, `.prettierrc`, `.nvmrc` (`24`).
- Create: `apps/api/package.json`, `apps/api/src/index.ts` (exporta `versao = "0.0.0"`), `apps/api/test/smoke.test.ts`; idem mínimo para `packages/shared` (`src/index.ts`, teste smoke). `apps/mobile` e `packages/ui` só com `package.json` + `README.md` ("criado na Fase 3").
- Create: `.github/workflows/ci.yml` — Node 24, `npm ci`, `npm run lint`, `npm test`, `npm run verificar`.

- [x] **Step 1: Teste smoke.** `apps/api/test/smoke.test.ts`: `expect(versao).toBe("0.0.0")`; idem `packages/shared`.
- [x] **Step 2:** Rodar `npm test` antes de criar `src/index.ts`. Expected: FAIL (módulo não encontrado).
- [x] **Step 3:** Criar os `index.ts`; rodar `npm install && npm run lint && npm test && npm run verificar`. Expected: tudo verde.
- [x] **Step 4:** Commit `chore: esqueleto do monorepo e CI`.

### Task 5: Entrega da fase

- [x] **Step 1:** Seguir a própria skill `organiza-tarefa-entregar`: push de `chore/fundacao`, PR, aguardar CI verde (`gh pr checks --watch`), merge squash.
- [x] **Step 2:** Rodar `organiza-handoff` registrando o fim da Fase 1 e "próximo: plano da Fase 2".
- [x] **Step 3:** Confirmar: `gh repo view robsonsaldanha/cnt-organiza` mostra `CLAUDE.md`, `docs/`, `.claude/skills/` na main; CI da main verde.
