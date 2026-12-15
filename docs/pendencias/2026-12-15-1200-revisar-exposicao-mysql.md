---
titulo: Revisar exposição de rede do MySQL da VPS
status: aberta
prioridade: alta
criada: 2026-12-15
modulo: infra
branch:
fechada_em:
---

## Contexto

O MySQL da VPS é compartilhado com outros sistemas. Antes de colocar dados do CNT Organiza nele, a exposição de rede precisa ser revisada. Detalhes técnicos ficam fora do repo (público), em `_privado/`.

## O que precisa ser feito

1. Revisar, com o Robson, a exposição de rede do MySQL e quais sistemas dependem dela.
2. Restringir ao mínimo necessário (firewall/bind) sem quebrar os outros sistemas.
3. Independente disso: o usuário MySQL do CNT Organiza é só `@'localhost'`.

## Resolução
