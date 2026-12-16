# 0005 — Cifra com AAD e subchaves

**Data:** 2026-12-16 · **Status:** aceita · **Quem decidiu:** Claude (pendência de segurança da Fase 2; Robson autorizou aplicar)

## Contexto

Na v1, cada campo era cifrado com AES-256-GCM e a chave da família, mas sem nada que amarrasse o valor ao seu lugar. Quem tivesse escrita no banco (sem a chave) podia copiar um valor cifrado de uma linha para outra, ou de uma coluna para outra da mesma família, e a API leria o valor trocado sem perceber. A chave-mestra também embrulhava as chaves das famílias diretamente e o mesmo HMAC servia para e-mail e IP.

## Decisão

- **Formato v2:** AES-256-GCM com AAD = `cnt-organiza|tabela|coluna|id`. Valor fora do lugar não decifra. A API recusa a v1; só a migração lê a v1.
- **Embrulho:** a chave de cada família é embrulhada por uma subchave da mestra (HKDF, uso "embrulho"), com AAD do id da família.
- **HMAC por uso:** e-mail continua com `CHAVE_HMAC` (hashes gravados não mudam); IP, link do APK e deduplicação de sugestões usam subchaves.
- **Avisos** de uma família usam a chave da família (antes, a do sistema).
- **Migração** (`npm run db:migrar-cifra -w apps/api`): sem `--aplicar` só confere; com `--aplicar` regrava tudo numa transação. Idempotente.

## Alternativas

- **AAD só com o id da linha:** deixaria trocar valores entre colunas da mesma linha (ex.: descrição ↔ favorecido). Descartada.
- **Aceitar v1 e v2 para sempre:** um atacante poderia gravar um valor v1 trocado e a API leria. Descartada.

## Consequências

- Todo ponto que cifra ou decifra precisa saber tabela, coluna e id (o compilador obriga: o parâmetro é obrigatório).
- Copiar linhas cifradas de um lugar para outro direto no banco deixa de funcionar — é o objetivo.
