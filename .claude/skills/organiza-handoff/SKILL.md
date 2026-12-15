---
name: organiza-handoff
description: Use ao terminar uma sessão no CNT Organiza ou antes de trocar de computador — "faz o handoff", "vou parar por hoje", "salva onde paramos". Salva uma passagem completa em docs/handoffs/ para qualquer sessão futura continuar.
---

# organiza-handoff

## Passos

1. Colete: branch atual, último commit (`git log -1 --oneline`), `git status`, PRs abertos, plano em andamento e tarefas marcadas.
2. Crie `docs/handoffs/AAAA-MM-DD-HHMM-<slug>.md` a partir de `docs/handoffs/_modelo.md` (hora local; nunca sobrescreva).
3. Preencha **todas** as seções, concretas o bastante para alguém sem memória desta conversa continuar:
   - Objetivo da sessão · Estado atual (o que funciona, o que não) · Arquivos tocados · Decisões tomadas (e quem decidiu) · O que foi tentado e não funcionou · Próximos passos numerados · Pendências criadas.
4. Itens soltos que não serão feitos agora → `organiza-pendencia-nova`.
5. Atualize `docs/sessoes/AAAA-MM-DD.md` com o resumo da sessão.
6. **Commit e push** na branch atual (`docs: handoff <slug>`; `git push -u origin HEAD`). Se estiver na main sem tarefa aberta, crie `docs/handoff-<AAAA-MM-DD-HHMM>` e entregue pela `organiza-tarefa-entregar` — nada vai direto para a main.
7. Confirme ao Robson o caminho do handoff.

## Nunca

- Escrever segredo, senha, e-mail real, IP ou dado financeiro no handoff (repo público).
