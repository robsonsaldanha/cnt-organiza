# Compromissos (contas a pagar com prazo, renovação e reajuste) — design

**Data:** 2026-12-16 · **Pedido e decisões de produto:** Robson · **Desenho técnico:** Claude (aprovado pelo Robson: "Prossiga")

## Por quê

O Robson vai zerar o banco e cadastrar tudo do zero. Para isso precisa registrar o que paga com o prazo real: parcelado, recorrente com ou sem prazo, e contratos que renovam sozinhos com reajuste, cujo valor novo ele informa quando souber. E "conta" hoje significa duas coisas (conta bancária e conta a pagar), o que confunde.

## Objetivos

- Cadastrar um **compromisso** (o que se paga) em três tipos: **uma vez**, **parcelado**, **recorrente** (mensal ou anual, sem prazo ou com prazo).
- Recorrente com prazo: no fim, **encerra**, **renova (mesmo valor)** ou **renova com reajuste**. Com reajuste, o próximo período nasce com "valor a definir" e o app pede o valor novo (o Robson sempre digita o valor, sem percentual).
- Em todos: forma de pagamento, conta/cartão de onde sai, quem paga, categoria, família/individual, lembrete.
- Tela do compromisso: prazo ("parcela 5 de 12", "renova em 03/2027"), histórico de valores (reajustes), editar (vale para os vencimentos pendentes daqui pra frente), informar valor novo, encerrar, excluir.
- Nomes: **conta** = só conta bancária/cartão ("Contas e cartões"); **compromisso** = o que se paga; **vencimento** = cada data a pagar. A aba "A pagar" lista vencimentos.

## Não objetivos

- Reajuste por índice/percentual (decisão do Robson: sempre digita o valor).
- Mudar o dia do vencimento do compromisso inteiro (edita-se um vencimento por vez).
- Migrar dados antigos: o banco será zerado depois desta entrega.

## Abordagens

- **A. Compromisso como entidade-mãe dos vencimentos (escolhida).** Tabela `compromisso` guarda as regras (tipo, prazo, ciclo, renovação, valor atual); `conta_pagar` continua sendo cada vencimento, com `compromisso_id`, `ciclo` e número. Recorrentes sem prazo e renovações são geradas aos poucos ("abastecer") quando a família abre as listas.
- **B. Só mais colunas em `conta_pagar`** (prazo e renovação repetidos em cada linha). Sem lugar natural para histórico de valores, "valor novo" e encerrar; regras espalhadas. Descartada.
- **C. Job agendado na VPS gerando vencimentos.** Mais peças (cron, falhas silenciosas) para um volume pequeno. Descartada: a geração preguiçosa nas leituras basta.

## Regras

- **Uma vez:** 1 vencimento.
- **Parcelado:** N vencimentos mensais (2–120), gerados de uma vez; termina na última. Mostra "n/N".
- **Recorrente sem prazo:** vencimentos gerados até 12 meses à frente de hoje (mensal) ou 2 anos (anual), completados a cada leitura.
- **Recorrente com prazo (N períodos):** ciclo de N vencimentos gerados de uma vez. Faltando 45 dias ou menos para o último vencimento do ciclo:
  - `encerrar`: nada;
  - `renovar`: gera o próximo ciclo com o mesmo valor;
  - `reajustar`: gera o próximo ciclo com valor a definir, marca o compromisso como **precisa de valor** e cria aviso para o dono.
- **Informar valor novo:** grava no compromisso, preenche os vencimentos pendentes sem valor e registra no histórico.
- **Editar:** vale para o compromisso e os vencimentos pendentes com data ≥ hoje. Mudança de valor entra no histórico.
- **Encerrar:** para de gerar; vencimentos pendentes com data ≥ hoje são descartados (atrasados ficam).
- **Excluir:** exclusão lógica do compromisso; pendentes descartados.
- Geração idempotente: índice único (`compromisso_id`, `ciclo`, `parcela_numero`) e inserção que ignora repetidos.
- Permissões, visibilidade, cifra (AAD), auditoria e exclusão lógica seguem as regras atuais de `conta_pagar`.
- O `POST /contas-pagar` antigo continua funcionando (app 0.3.0 instalado até receber a atualização).

## Deixado para quem implementa

Nomes de rotas e campos, telas e textos, dentro das regras acima. A entrega vai por atualização automática (só JS) para o app 0.3.0.
