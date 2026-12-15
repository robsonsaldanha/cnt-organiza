---
name: organiza-pendencia-nova
description: Use quando algo precisa ficar registrado para depois no CNT Organiza — "anota isso", "deixa pendente", "lembra de...", "cria uma pendência", ou quando você mesmo achar algo fora do escopo da tarefa atual.
---

# organiza-pendencia-nova

## Passos

1. Nome: `docs/pendencias/AAAA-MM-DD-HHMM-<slug>.md` (hora local; nunca sobrescrever).
2. Copie `docs/pendencias/_modelo.md` e preencha o frontmatter:
   - `titulo`, `status: aberta`, `prioridade` (alta = segurança/dado/bloqueia uso; media = padrão; baixa = melhoria), `criada`, `modulo`, `branch` (vazio se nenhuma).
3. **Contexto:** por que existe, onde foi notado (arquivo, tela, conversa).
4. **O que precisa ser feito:** passos concretos ou critério de pronto.
5. Commit na branch atual (`docs: pendência <slug>`). Na main sem tarefa: branch `docs/pendencia-<slug>` + `organiza-tarefa-entregar`.
6. Confirme ao Robson em uma linha.
