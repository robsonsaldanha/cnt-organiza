# Tabela TACO

Dados de referência do Fitness: **Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição revisada e ampliada** — NEPA/Unicamp, Campinas, 2011. A publicação permite a reprodução total ou parcial desde que citada a fonte; o app cita a fonte na tela de alimentos.

- `food.csv`, `categories.csv`, `nutrients.csv`: a TACO em CSV, como publicada no projeto `raulfdm/taco-api` (GitHub, licença MIT), conferida por amostragem com a publicação original (valores por 100 g da parte comestível).
- `gerar-sql.mjs`: gera os `INSERT` da tabela `alimento_taco` e os acrescenta ao fim de uma migração. Alimentos sem valor de energia na tabela ficam de fora (6 de 597).

Para recriar a migração (por exemplo, ao renumerar depois de outra migração entrar na `main`):

Apague antes a migração antiga, o snapshot dela em `drizzle/meta/` e a entrada no `_journal.json`.

```bash
cd apps/api && npx drizzle-kit generate --name taco && cd ../..
node scripts/taco/gerar-sql.mjs apps/api/drizzle/<NNNN>_taco.sql
```
