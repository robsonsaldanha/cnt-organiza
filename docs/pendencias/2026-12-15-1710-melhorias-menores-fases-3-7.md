---
titulo: Melhorias menores da revisão das fases 3–7
status: fechada
prioridade: baixa
criada: 2026-12-15
modulo: financas
branch: fix/melhorias-seguranca, feat/cifra-aad
fechada_em: 2026-12-16
---

## Contexto

A revisão de segurança das fases 3–7 achou 6 pontos importantes (corrigidos com testes no PR #8) e estes menores, adiados.

## O que precisa ser feito

- ~~Fila nativa de notificações: hoje é esvaziada antes do envio; se o app morrer no meio, a leitura se perde. Só retirar da fila depois do envio.~~ (feito)
- ~~Limpar a lista de reenvio em memória ao sair da conta.~~ (feito)
- ~~Conta a pagar já paga ou descartada ainda aceita edição (descola do lançamento). Recusar fora de `pendente`.~~ (feito)
- ~~Aviso de limite de cartão cifrado com a chave do sistema; passar para a chave da família.~~ (feito em `feat/cifra-aad`)
- ~~Lixeira sem `familiaId`: gravar um `acesso_dev` em cada família listada, não só no log do sistema.~~ (feito)
- ~~Reset de senha pelo dev aceita outra conta dev como alvo; bloquear.~~ (feito)
- ~~Token do link do APK aparece no log de acesso (vale 5 min). Mascarar `?t=` no log.~~ (feito)
- ~~Lançamento da família numa conta que a pessoa não vê ainda mostra o `contaId`. Sugestão considera contas excluídas.~~ (feito)

## Resolução

Todos os itens feitos em `fix/melhorias-seguranca` e `feat/cifra-aad`, com testes.
