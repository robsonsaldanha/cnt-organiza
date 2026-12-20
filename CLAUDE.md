# CNT Organiza — instruções do projeto

App de organização pessoal e familiar (finanças, rotinas, tarefas). App Android nativo (Expo/React Native) e site com login, do mesmo código. Hoje usado por um casal; construído para muitas famílias no futuro (multi-família, LGPD, suporte pelo dono do sistema).

**Papéis nesta parceria:** o Robson decide o produto. O Claude é o responsável técnico: arquitetura, código, testes, docs e **todo o fluxo git** (branch, commit, PR, merge) sem pedir autorização ao Robson. Pergunte só o que é decisão de produto.

## Regras inegociáveis

1. **Nada é lançado sozinho.** Todo lançamento é manual: alguém digita e salva. A leitura de notificações dos bancos foi removida (decisão do Robson, [ADR 0006](docs/decisoes/0006-sem-leitura-de-notificacoes.md)).
2. **Nada é apagado de verdade.** Toda exclusão é lógica (`excluido_em`, `excluido_por`). Só a conta dev reativa.
3. **Dados sensíveis cifrados** na aplicação (AES-256-GCM, chave por família). Nunca em texto claro no banco nem em log.
4. **Repo público: nenhum segredo versionado.** Sem `.env`, chaves, senhas, e-mails reais, IP da VPS ou dados financeiros. Dados privados ficam em `_privado/` (ignorado pelo git).
5. **Docs no mesmo PR.** Toda mudança de comportamento atualiza o doc correspondente em `docs/` (ver tabela em [`docs/README.md`](docs/README.md)).
6. **Auditoria de tudo:** inclusão, edição, exclusão, reativação, login, reset de senha, mudança de permissão e todo acesso da conta dev a dados de uma família.
7. **Visual iOS** mesmo no Android, sobre os tokens do [`cnt-front-end`](https://github.com/robsonsaldanha/cnt-front-end).
8. Idioma: docs, commits, textos de UI em **português do Brasil**.

## Stack

- Monorepo **npm workspaces**: `apps/api` (Node + TypeScript + Fastify + Drizzle + MySQL), `apps/mobile` (Expo + Expo Router, Android e web), `packages/ui` (design system iOS), `packages/shared` (tipos, schemas Zod, regras).
- Testes: Vitest. Lint: ESLint + Prettier. CI: GitHub Actions.
- Servidor: VPS acessada por `ssh cnt-vps` (host/porta na config SSH local). MySQL já existente; banco e usuário **exclusivos** deste projeto, usuário MySQL só `@'localhost'`. **Proibido alterar qualquer configuração do MySQL** (decisão do Robson: outros sistemas dependem dele).

## Comandos

```bash
npm install          # instala tudo
npm test             # testes de todos os workspaces
npm run lint         # ESLint + Prettier
npm run verificar    # links dos docs + validação das skills
```

## Onde está cada coisa

- Design aprovado: [`docs/superpowers/specs/2026-12-15-cnt-organiza-design.md`](docs/superpowers/specs/2026-12-15-cnt-organiza-design.md)
- Planos por fase: [`docs/superpowers/plans/`](docs/superpowers/plans/)
- Cérebro do projeto: [`docs/README.md`](docs/README.md)
- Fluxo de trabalho (branches, commits, PR): [`docs/FLUXO-DE-TRABALHO.md`](docs/FLUXO-DE-TRABALHO.md)

## Skills do projeto (`.claude/skills/`)

| Skill | Quando usar |
|---|---|
| `organiza-inicio` | Começo de toda sessão, em qualquer computador |
| `organiza-tarefa-nova` | Começar uma tarefa nova (cria branch) |
| `organiza-tarefa-retomar` | Voltar para uma branch/tarefa pendente |
| `organiza-tarefa-entregar` | Terminar: testes, docs, PR, merge |
| `organiza-docs` | Conferir e atualizar `docs/` conforme o código |
| `organiza-handoff` | Fim de sessão: salvar handoff completo |
| `organiza-relatorio` | Relatório geral do que foi feito e do que falta |
| `organiza-pendencia-nova` | Registrar uma pendência |
| `organiza-pendencia-listar` | Consultar/fechar pendências |
| `organiza-banco` | Criar e aplicar migração na VPS (com backup) |
| `organiza-deploy` | Publicar na VPS e verificar |
| `organiza-decisao` | Registrar decisão técnica (ADR) |
| `organiza-seguranca` | Revisão de segurança antes de entregar |

**Começo de sessão:** rode `organiza-inicio`. **Fim de sessão:** rode `organiza-handoff`.
