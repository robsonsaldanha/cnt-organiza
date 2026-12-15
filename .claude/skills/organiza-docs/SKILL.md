---
name: organiza-docs
description: Use antes de entregar qualquer mudança no CNT Organiza, ou quando o Robson perguntar se a documentação está em dia — "atualiza os docs", "o docs está certo?". Confere o docs/ contra o código alterado e atualiza.
---

# organiza-docs

Regra: se código e doc discordam, o doc está errado e é corrigido no mesmo PR.

## Passos

1. `git diff main...HEAD --stat` (ou `git diff --stat` se nada commitado ainda).
2. Para cada arquivo alterado, ache o doc na tabela **"Qual doc atualizar quando"** de `docs/README.md`.
3. Leia cada doc afetado e atualize o que mudou: regras, campos, fluxos, comandos, estado ("planejado" → "implementado").
4. Arquivo alterado que não cabe em nenhuma linha da tabela → adicione a linha na tabela (e crie doc se for módulo novo, linkando no índice).
5. Decisão técnica com alternativas → `organiza-decisao`.
6. `CLAUDE.md` mudou de verdade? (stack, comandos, regras, skills) → atualize.
7. `npm run verificar` → `0 links quebrados` e skills válidas.
8. Liste ao final quais docs foram atualizados (entra na descrição do PR).
