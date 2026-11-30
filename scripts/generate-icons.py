"""Build the home screen icons from the existing TCGo logo.

    python3 scripts/generate-icons.py      (needs Pillow)

Writes, under public/:
  apple-touch-icon.png    180x180, iPhone/iPad "Add to Home Screen". iOS
                          ignores manifest icons and SVG, needs an opaque PNG
                          and rounds the corners itself.
  pwa-192x192.png         Android/Chrome manifest icons ("any"). Real pixel
  pwa-512x512.png         sizes, so they match the sizes declared in the manifest.
  maskable-512x512.png    Android adaptive icon ("maskable"). The launcher may
                          crop to a circle, so the logo stays inside the
                          central 80% safe zone.

The logo is never redrawn: it is cropped from tcgo_sprites.png (wordmark plus
sparkles) and centred on a white tile. Re-run after changing the logo, and keep
the icon entries in nuxt.config.ts (pwa.manifest.icons, app.head.link) in step.
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
BACKGROUND = (255, 255, 255)

# (file name, size in px, logo width as a fraction of the tile)
ICONS = [
    ("apple-touch-icon.png", 180, 0.82),
    ("pwa-192x192.png", 192, 0.82),
    ("pwa-512x512.png", 512, 0.82),
    # Safe zone is a circle of radius 40%; the wide wordmark's corners must
    # stay inside it, so it is drawn smaller.
    ("maskable-512x512.png", 512, 0.66),
]


def main() -> None:
    source = Image.open(PUBLIC / "tcgo_sprites.png").convert("RGBA")
    # Ignore the near-invisible glow (alpha <= 8) so the visible artwork,
    # not its faint halo, is what gets centred.
    visible = source.getchannel("A").point(lambda a: 255 if a > 8 else 0)
    logo = source.crop(visible.getbbox())
    for name, size, width_ratio in ICONS:
        w = round(size * width_ratio)
        h = round(logo.height * w / logo.width)
        scaled = logo.resize((w, h), Image.LANCZOS)
        tile = Image.new("RGBA", (size, size), BACKGROUND + (255,))
        tile.alpha_composite(scaled, ((size - w) // 2, (size - h) // 2))
        tile.convert("RGB").save(PUBLIC / name, optimize=True)
        print(f"wrote public/{name}")


if __name__ == "__main__":
    main()
