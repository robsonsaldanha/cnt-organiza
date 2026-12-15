# 0002 — Criptografia com chave por família

**Data:** 2026-12-15 · **Status:** aceita · **Quem decidiu:** Claude (a partir das regras do Robson)

## Contexto

Dados sensíveis precisam ficar cifrados. Ao mesmo tempo: o admin da família pode liberar a visibilidade dos individuais ("A vê B"), a conta dev dá suporte a todos, e a API precisa calcular totais.

## Decisão

AES-256-GCM na aplicação, **uma chave por família** (envelope: chave da família cifrada pela chave-mestra que fica só no `.env` da VPS). A API decifra. Privacidade entre adultos garantida por **permissão + auditoria**, não por chave.

## Alternativas

- **Chave por pessoa / ponta a ponta:** impediria visibilidade configurável, suporte do dev e totais no servidor. Descartada.
- **Só cifra de disco do MySQL:** não protege contra quem lê o banco. Insuficiente.

## Consequências

- Vazamento do banco sozinho não expõe dados; vazamento do banco **e** da chave-mestra, sim — a chave-mestra fica só na VPS, com permissão restrita.
- Busca por campo cifrado só via hash HMAC (ex.: e-mail).
