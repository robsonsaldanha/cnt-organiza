"""
Converte a planilha de controle financeiro (cópia em _privado/) em JSON normalizado para a
importação (apps/api/src/cli/importar-planilha.ts). Nada de dado pessoal neste arquivo:
as regras específicas (nomes de pessoas, credores, categorias) ficam num mapeamento em _privado/.

Uso:
  python scripts/importacao/planilha-para-json.py _privado/PLANILHA.xlsx _privado/importacao/mapeamento.json _privado/importacao/linhas.json

Colunas esperadas (1ª aba): VENCIMENTO, NOME, CATEGORIA, VALOR, TIPO, RESPONSÁVEL, MÉTODO, STATUS.
"""
import json
import sys
import unicodedata
from collections import defaultdict

import openpyxl


def sem_acento(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower().strip()


METODOS = {"pix": "pix", "credito": "credito", "debito": "debito", "boleto": "boleto", "dinheiro": "dinheiro"}


def main(planilha: str, mapeamento: str, saida: str) -> None:
    regras = json.load(open(mapeamento, encoding="utf-8"))
    nomes = {sem_acento(k): v for k, v in regras.get("nomes", {}).items()}  # grafia → nome canônico
    por_nome = {sem_acento(k): v for k, v in regras.get("categoria_por_nome", {}).items()}
    colunas = {sem_acento(k): v for k, v in regras.get("coluna_categoria", {}).items()}  # valor da coluna → {categoria, favorecido}
    parcelados = {sem_acento(n) for n in regras.get("parcelados", [])}

    wb = openpyxl.load_workbook(planilha, data_only=True, read_only=True)
    linhas = []
    for r in list(wb.worksheets[0].iter_rows(values_only=True))[1:]:
        if not r or r[0] is None:
            continue
        venc, nome, cat, valor, _tipo, resp, metodo, status = r[:8]
        nome = " ".join(str(nome).split())
        nome = nomes.get(sem_acento(nome), nome)
        col = colunas.get(sem_acento(str(cat)), {"categoria": str(cat).strip(), "favorecido": None})
        categoria = por_nome.get(sem_acento(nome), col.get("categoria"))
        centavos = round(float(valor or 0) * 100)
        linhas.append(
            {
                "vencimento": venc.strftime("%Y-%m-%d"),
                "descricao": nome,
                "categoria": categoria,
                "favorecido": col.get("favorecido"),
                "valorCentavos": centavos if centavos > 0 else None,
                "pagoPor": str(resp).strip(),
                "metodo": METODOS.get(sem_acento(str(metodo)), None),
                "paga": sem_acento(str(status)) == "pago",
            }
        )

    # Parcelas: numera por (descrição, favorecido) em ordem de vencimento.
    grupos = defaultdict(list)
    for l in linhas:
        if sem_acento(l["descricao"]) in parcelados:
            grupos[(l["descricao"], l["favorecido"])].append(l)
    for itens in grupos.values():
        itens.sort(key=lambda x: x["vencimento"])
        for i, l in enumerate(itens, 1):
            l["parcelaNumero"], l["parcelaTotal"] = i, len(itens)

    json.dump({"linhas": linhas}, open(saida, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(linhas)} linhas -> {saida}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
