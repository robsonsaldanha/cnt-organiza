# Tarefas — design

**Data:** 2026-12-16 · **Pedido e decisões de produto:** Robson ("tudo, bem completo: tarefas diárias e rotineiras e lembrar algo imprevisto; fácil de adicionar e configurar") · **Desenho técnico:** Claude

## Por quê

O casal organiza casa, rotinas e pendências de cabeça ou em lugares soltos. O módulo junta tudo: o que se repete (lixo toda terça, remédio todo dia), o que surge do nada ("ligar pro encanador") e projetos com etapas (reforma, viagem). O critério de sucesso é **anotar em 2 segundos** e **não esquecer**.

## Objetivos

- **Captura rápida:** uma linha só, de qualquer tela de Tarefas, que entende português: `pagar luz amanhã 9h #casa !alta @Samila` → data, hora, etiqueta, prioridade e responsável. Sem nada além do título, cai na **Caixa de entrada**.
- **Listas** da família (todos veem) ou pessoais (dono + quem o vê, regra "A vê B" de [PERMISSOES](../../PERMISSOES.md)), com ícone e cor.
- **Duas visões por lista:** **lista** (agrupada por prazo) e **kanban** com colunas configuráveis (padrão: A fazer · Fazendo · Feito; uma coluna marcada como "concluída"). Mover cartão: arrastar no site; no celular, segurar e arrastar ou "Mover para…".
- **Tarefa:** título, notas, lista, coluna, responsável (membro), prazo (data e hora opcional), prioridade (nenhuma/baixa/média/alta), etiquetas, checklist (subitens com progresso), repetição, lembrete.
- **Repetição:** diária, a cada N dias, dias da semana (seg/qua/sex), mensal (dia X ou "última sexta"), anual; contada **pela data prevista** ou **a partir de quando foi concluída** ("regar plantas 3 dias depois da última vez"). Concluir uma repetida cria a próxima e guarda o histórico (sequência de dias cumpridos).
- **Lembrete:** notificação no celular na hora, X minutos antes, ou no dia às 8h; vale também para rotinas.
- **Telas:** **Hoje** (atrasadas + hoje), **Próximos 7 dias**, **Caixa de entrada**, **Listas**, **Concluídas**, busca e filtros (responsável, etiqueta, prioridade).
- **Relatórios:** concluídas por semana e por pessoa, no prazo × atrasadas, por lista e etiqueta, sequências das rotinas, o que está parado há mais tempo.
- Concluir com um toque (bolinha), desfazer por alguns segundos.

## Não objetivos (por agora)

Anexos e fotos; comentários; convidar gente de fora da família; integração com Google Agenda.

## Regras

- Títulos, notas, itens de checklist e nomes de listas/etiquetas são **cifrados** (AES-256-GCM com AAD, chave da família), como finanças.
- Exclusão lógica; auditoria em toda escrita; permissões e visibilidade iguais às de finanças (individual: dono + quem vê; editar: dono, admin ou dev).
- Responsável recebe a tarefa no "Hoje" dele; tarefa da família sem responsável aparece para todos.
- O parser da captura rápida é função pura testada (hoje, amanhã, depois de amanhã, dias da semana, "dia 20", "20/12", horas "9h", "9:30", "às 14h", `#etiqueta`, `!alta|!media|!baixa`, `@nome` pelo primeiro nome do membro); o que não entende fica no título.
- Lembretes são agendados no aparelho (expo-notifications) a partir das tarefas visíveis da pessoa; reagendados ao abrir o app e ao mudar a tarefa.

## Abordagens

- **A. Tabelas próprias (lista, coluna, tarefa, item, etiqueta, ocorrência concluída) e geração da próxima repetição ao concluir (escolhida).** Simples, histórico claro, sem job no servidor.
- B. Gerar ocorrências futuras de rotinas de uma vez (como as contas a pagar antigas): enche o banco e complica editar a regra. Descartada.
- C. Reaproveitar `conta_pagar`/compromissos: domínios diferentes, permissões diferentes. Descartada.

## Deixado para quem implementa

Nomes de tabelas/rotas, telas e textos, dentro das regras acima. Base nativa (notificações) e a aba "Tarefas" já existem (preparadas antes). Entrega pela atualização automática.
