---
titulo: Revisar exposição de rede do MySQL da VPS
status: fechada
prioridade: alta
criada: 2026-12-15
modulo: infra
branch:
fechada_em: 2026-12-15
---

## Contexto

O MySQL da VPS é compartilhado com outros sistemas. Antes de colocar dados do CNT Organiza nele, a exposição de rede precisa ser revisada. Detalhes técnicos ficam fora do repo (público), em `_privado/`.

## Decisões do Robson (2026-12-15)

- **Nenhum sistema conecta no MySQL de fora da VPS.**
- **Proibido alterar qualquer configuração do MySQL** (outros sistemas dependem dele).

## O que precisa ser feito

1. Usuário MySQL do CNT Organiza só `@'localhost'`, privilégios só no banco do projeto (não altera configuração do MySQL).
2. Opção que não toca o MySQL: regra de firewall — aprovada pelo Robson, mas **desnecessária** (ver resolução).

## Resolução

Inspeção em 2026-12-15: o MySQL **já escuta só em localhost** e o firewall (ufw) da VPS nega por padrão toda entrada sem regra explícita — não há regra para o MySQL. Teste de conexão vinda de fora: recusada. O alerta antigo estava desatualizado. **Nada foi alterado** (nem MySQL, nem firewall).
