# Módulo Finanças

Origem: [design §7 e §7.1](../superpowers/specs/2026-12-15-cnt-organiza-design.md#7-modelo-de-domínio). Estado: **planejado (Fase 4)**.

## Conceitos

- **Conta financeira:** pessoal por padrão; **conjunta** opcional (habilitada pelo admin). Tipos: corrente, poupança, carteira digital, dinheiro. Tem **saldo inicial**; saldo atual = inicial + lançamentos confirmados.
- **Cartão de crédito:** tem dono, dia de fechamento e vencimento. Pode ser **repassado** a outro membro com **limite próprio**. Estourar limite gera alerta (usuário e admin), não bloqueio.
- **Lançamento:** valor, tipo (despesa, receita, transferência), data, descrição, **categoria**, **favorecido**, conta ou cartão, escopo (família/individual), **pago por**, origem (manual/notificação), parcela.
- **Conta a pagar:** descrição, valor, vencimento, recorrência, status (pendente/paga), lembrete local antes do vencimento. Marcar como paga gera o lançamento.
- **Recorrência:** valor padrão editável daqui pra frente; opção "valor a definir".
- **Parcelamento/empréstimo:** total, nº de parcelas, valor, credor, progresso ("12/24"); parcelas futuras geradas.
- **Categorias:** lista padrão editável pela família. **Favorecido** é campo separado (proprietário, banco credor, loja).
- **Listas fixas** para método (PIX, boleto, crédito, débito, dinheiro), banco e categoria — sem texto livre.

## Regras

- **Cartão:** compra conta como gasto **no mês da compra**. A **fatura** é gerada como conta a pagar; pagá-la é **transferência** (conta → cartão), não gasto novo.
- **Transferência** entre contas não é gasto nem receita.
- **Notificação × conta a pagar:** se uma notificação de pagamento bate com conta pendente próxima do vencimento, a sugestão oferece "marcar como paga" em vez de criar lançamento novo.
- **Atrasadas** são destacadas e pedem pagar ou descartar.
- Todo lançamento confirmado é editável e excluível (exclusão lógica).

## Visão do mês

Entradas, saídas, por categoria, o que falta pagar, fatura a pagar — família e individual separados (individual respeita [visibilidade](../PERMISSOES.md)).

## Importação da planilha

Script único (não é tela) que importa histórico, recorrentes e parcelas em aberto da planilha do Robson (cópia em `_privado/`, fora do git), normalizando grafias e separando categoria × favorecido. Revisão do Robson antes de gravar.

## Futuro

Mesada: transferência recorrente responsável → dependente.
