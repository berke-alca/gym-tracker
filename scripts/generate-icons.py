"""Erzeugt die PNG-App-Icons (Hantel auf Lime) – einmalig ausführen: python3 scripts/generate-icons.py"""
from PIL import Image, ImageDraw

LIME = (197, 248, 42, 255)
DARK = (11, 11, 13, 255)


def draw_icon(size: int, maskable: bool = False, rounded: bool = True) -> Image.Image:
    s = 4  # Supersampling für glatte Kanten
    S = size * s
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, S, S], fill=LIME)  # randlos, Inhalt in Safe-Zone
        scale = 0.62
    else:
        r = int(S * 0.25) if rounded else 0
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=r, fill=LIME)
        scale = 1.0
    off = (1 - scale) / 2 * S
    u = S / 64 * scale

    def rect(x, y, w, h, rad):
        d.rounded_rectangle([off + x * u, off + y * u, off + (x + w) * u, off + (y + h) * u], radius=rad * u, fill=DARK)

    rect(10, 22, 7, 20, 2.5)
    rect(18, 17, 7, 30, 2.5)
    rect(39, 17, 7, 30, 2.5)
    rect(47, 22, 7, 20, 2.5)
    rect(25, 29, 14, 6, 2)
    return img.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    out = "public/icons"
    draw_icon(192).save(f"{out}/icon-192.png")
    draw_icon(512).save(f"{out}/icon-512.png")
    draw_icon(512, maskable=True).save(f"{out}/icon-maskable-512.png")
    # iOS rundet selbst ab -> volles Quadrat
    draw_icon(180, rounded=False).save(f"{out}/apple-touch-icon.png")
    draw_icon(48).save(f"{out}/favicon-48.png")
    print("Icons erzeugt")
