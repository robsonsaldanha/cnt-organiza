"""Gera os ícones do CNT Organiza (app Android, site e atalho no PC) a partir da logo CNT.

Uso: python scripts/icones/gerar-icones.py
Fontes (cópias recortadas da logo oficial, que fica no OneDrive do Robson):
- cnt-logo.png: selo dourado com letras azul-marinho (versão principal);
- cnt-logo-mono.png: selo preto, usado para o ícone monocromático do Android.
Desenho: selo centralizado sobre fundo azul-marinho da marca (#004267).
"""
from pathlib import Path

from PIL import Image, ImageDraw

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parents[1]
ASSETS = RAIZ / "apps" / "mobile" / "assets"
PUBLICO = RAIZ / "apps" / "mobile" / "public"
MARINHO_CLARO = (0, 82, 128)
MARINHO = (0, 66, 103)
MARINHO_ESCURO = (0, 44, 72)
LOGO = Image.open(AQUI / "cnt-logo.png").convert("RGBA")
SS = 4


def fundo(lado: int) -> Image.Image:
    """Azul-marinho com leve degradê diagonal."""
    pequeno = Image.new("RGB", (64, 64))
    px = pequeno.load()
    for y in range(64):
        for x in range(64):
            t = (x + y) / 126
            a, b = (MARINHO_CLARO, MARINHO_ESCURO)
            px[x, y] = tuple(round(i + (j - i) * t) for i, j in zip(a, b))
    return pequeno.resize((lado, lado), Image.BICUBIC)


def selo(lado: int, largura: float, logo: Image.Image = LOGO) -> Image.Image:
    """Logo centralizada em quadro transparente; `largura` = fração do lado."""
    quadro = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    w = round(lado * largura)
    h = round(w * logo.height / logo.width)
    img = logo.resize((w, h), Image.LANCZOS)
    quadro.alpha_composite(img, ((lado - w) // 2, (lado - h) // 2))
    return quadro


def mono(lado: int, largura: float) -> Image.Image:
    """Silhueta branca do selo (letras vazadas) para o ícone temático do Android."""
    src = Image.open(AQUI / "cnt-logo-mono.png").convert("RGBA")
    r, g, b, a = src.split()
    escuro = Image.eval(r, lambda v: 255 if v < 128 else 0)  # selo preto; letras brancas somem
    alfa = Image.composite(a, Image.new("L", src.size, 0), escuro)
    branco = Image.new("RGBA", src.size, (255, 255, 255, 0))
    branco.putalpha(alfa)
    return selo(lado, largura, branco)


def arredondar(img: Image.Image, raio_frac=0.225) -> Image.Image:
    lado = img.size[0]
    mascara = Image.new("L", (lado * SS, lado * SS), 0)
    ImageDraw.Draw(mascara).rounded_rectangle(
        [0, 0, lado * SS - 1, lado * SS - 1], radius=round(lado * SS * raio_frac), fill=255
    )
    out = img.convert("RGBA")
    out.putalpha(mascara.resize((lado, lado), Image.LANCZOS))
    return out


def icone(lado: int, largura=0.8) -> Image.Image:
    base = fundo(lado).convert("RGBA")
    base.alpha_composite(selo(lado, largura))
    return base


def main():
    PUBLICO.mkdir(parents=True, exist_ok=True)
    icone(1024).convert("RGB").save(ASSETS / "icon.png")
    # Android adaptativo: o sistema recorta em círculo/squircle; selo dentro da zona segura.
    fundo(512).save(ASSETS / "android-icon-background.png")
    selo(512, 0.6).save(ASSETS / "android-icon-foreground.png")
    mono(432, 0.6).save(ASSETS / "android-icon-monochrome.png")
    arredondar(icone(1024)).save(ASSETS / "splash-icon.png")
    arredondar(icone(48, 0.92)).save(ASSETS / "favicon.png")
    arredondar(icone(256)).save(ASSETS / "marca.png")  # logo nas telas do app
    # Site / atalho no PC (PWA)
    arredondar(icone(192)).save(PUBLICO / "icone-192.png")
    arredondar(icone(512)).save(PUBLICO / "icone-512.png")
    icone(512, 0.62).convert("RGB").save(PUBLICO / "icone-mascara-512.png")
    icone(180).convert("RGB").save(PUBLICO / "apple-touch-icon.png")
    arredondar(icone(32, 0.94)).save(PUBLICO / "icone-32.png")
    print("ícones gerados")


if __name__ == "__main__":
    main()
