---
titulo: MySQL da VPS escutando em todas as interfaces (porta 3306)
status: aberta
prioridade: alta
criada: 2026-12-15
modulo: infra
branch:
fechada_em:
---

## Contexto

Monitoramento anterior da VPS apontou o MySQL escutando em `0.0.0.0:3306`. O mesmo MySQL atende outros sistemas, então não alteramos a configuração global sem avaliar com o Robson.

## O que precisa ser feito

1. Confirmar na VPS (`ss -tlnp | grep 3306`) e se algum sistema externo conecta remotamente.
2. Se nenhum: `bind-address = 127.0.0.1` ou bloquear 3306 no firewall.
3. Se algum: liberar só os IPs necessários no firewall.
4. Independente disso: o usuário MySQL do CNT Organiza é só `@'localhost'`.

## Resolução
