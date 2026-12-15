---
name: organiza-decisao
description: Use quando uma escolha técnica com alternativas for feita no CNT Organiza — biblioteca, formato, arquitetura, regra de segurança — ou quando o Robson decidir algo de produto que muda o técnico. Registra um ADR em docs/decisoes/.
---

# organiza-decisao

## Passos

1. Próximo número: maior `NNNN` em `docs/decisoes/` + 1 (4 dígitos).
2. Crie `docs/decisoes/NNNN-<slug>.md`:
   - Título · **Data** · **Status** (proposta | aceita | substituída por NNNN) · **Quem decidiu** (Robson / Claude)
   - **Contexto** · **Decisão** · **Alternativas** (e por que não) · **Consequências**
3. Adicione a linha na tabela de `docs/decisoes/README.md`.
4. Se substitui outra: mude o status da antiga para "substituída por NNNN".
5. Atualize os docs que a decisão afeta (ver `docs/README.md`).
6. Commit junto da tarefa.
