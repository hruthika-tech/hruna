"""
HRUNA brand assets, generated from the supplied artwork in brand-source/ (never edited in place):

  hruna-logo-primary-master.png         cream H + hanger on a deep burgundy square (1254x1254, opaque)
  hruna-logo-secondary-master.png       burgundy H with a cream hanger, transparent background
  hruna-dress-lineart-burgundy-master.png  burgundy dress line-art, transparent (for light backgrounds)
  hruna-dress-lineart-cream-master.png     cream dress line-art, transparent (for dark backgrounds)

Nothing is redrawn, recoloured or reshaped. The only operations are: cropping away fully transparent
margin, uniform scaling (premultiplied Lanczos, so edges never pick up a dark/light fringe), rounding
the primary logo's square corners for the email copy (the radius stays far outside the H), and placing
the secondary logo on a plain cream tile for the browser/app icons.

Writes
  public/brand/hruna-logo-primary.png          512x512   primary logo for the site (next/image resizes it)
  public/brand/hruna-logo.png                  512x512   same image; the Organization logo in lib/seo.ts
  public/brand/hruna-logo-secondary.png        h=512     secondary logo, aspect preserved
  public/brand/hruna-dress-lineart.png         h=800     burgundy dress line-art
  public/brand/hruna-dress-lineart-cream.png   h=800     cream dress line-art
  public/brand/email/hruna-logo-primary-144.png  144x144 primary logo, rounded corners baked in (emails
                                                         render it at 72px; Outlook ignores CSS radius)
  public/brand/email/hruna-dress-lineart-120.png h=120   dress line-art for the email footer (60px)
  public/brand/favicon_io/{favicon.ico (16/32/48), favicon-16x16.png, favicon-32x32.png,
    android-chrome-192x192.png, android-chrome-512x512.png, apple-touch-icon.png}
  app/favicon.ico, app/icon.png, app/apple-icon.png  (copies Next.js serves by file convention)

Icons use the SECONDARY logo on a cream tile: a transparent burgundy H would all but vanish on dark
browser tab bars, and the cream tile is the secondary logo's own colour pairing. apple-touch-icon is
opaque and square (iOS rounds it and paints transparency black); the others have rounded corners.

Run from the app root: python scripts/brand/build-brand-assets.py
"""

from pathlib import Path
import shutil

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "brand-source"
PUB = ROOT / "public" / "brand"
ICONS = PUB / "favicon_io"
EMAIL = PUB / "email"
LANCZOS = Image.Resampling.LANCZOS

# The cream of the logo's own hanger (sampled from the primary master), used for the icon tiles.
CREAM = (252, 242, 232)


def scale(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Uniform resize in premultiplied alpha (no fringes on transparent edges)."""
    if img.mode == "RGB":
        return img.resize(size, LANCZOS)
    return img.convert("RGBa").resize(size, LANCZOS).convert("RGBA")


def to_height(img: Image.Image, h: int) -> Image.Image:
    return scale(img, (round(img.width * h / img.height), h))


def crop_transparent(img: Image.Image, threshold: int = 0, pad_frac: float = 0.0) -> Image.Image:
    a = np.asarray(img.getchannel("A"))
    ys, xs = np.where(a > threshold)
    pad = round(max(np.ptp(xs), np.ptp(ys)) * pad_frac)
    box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + 1 + pad, img.width), min(ys.max() + 1 + pad, img.height))
    # Nothing visible may be cut off by the crop.
    assert a[: box[1]].max(initial=0) <= threshold and a[box[3]:].max(initial=0) <= threshold
    assert a[:, : box[0]].max(initial=0) <= threshold and a[:, box[2]:].max(initial=0) <= threshold
    return img.crop(box)


def rounded_mask(n: int, radius_frac: float) -> Image.Image:
    big = n * 4
    m = Image.new("L", (big, big), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, big - 1, big - 1), radius=round(big * radius_frac), fill=255)
    return m.resize((n, n), LANCZOS)


def icon(mark: Image.Image, px: int, mark_frac: float, rounded: bool) -> Image.Image:
    """The secondary mark centred on a cream tile, drawn at 1024 then scaled down to `px`."""
    S = 1024
    tile = Image.new("RGBA", (S, S), CREAM + (255,))
    k = mark_frac * S / max(mark.size)
    m = scale(mark, (round(mark.width * k), round(mark.height * k)))
    tile.alpha_composite(m, ((S - m.width) // 2, (S - m.height) // 2))
    if rounded:
        tile.putalpha(rounded_mask(S, 0.22))
    else:
        tile = tile.convert("RGB")
    return scale(tile, (px, px))


def main():
    PUB.mkdir(exist_ok=True)
    EMAIL.mkdir(exist_ok=True)
    ICONS.mkdir(exist_ok=True)

    # Primary: opaque square — only scaled.
    primary = Image.open(SRC / "hruna-logo-primary-master.png").convert("RGB")
    assert primary.width == primary.height, primary.size
    p512 = scale(primary, (512, 512))
    p512.save(PUB / "hruna-logo-primary.png", optimize=True)
    p512.save(PUB / "hruna-logo.png", optimize=True)
    p144 = scale(primary, (144, 144)).convert("RGBA")
    # Corner radius 22%: the clipped corners lie ~0.064 of the width in from each corner, while the
    # H starts ~0.19 in, so the rounding never touches the mark.
    p144.putalpha(rounded_mask(144, 0.22))
    p144.save(EMAIL / "hruna-logo-primary-144.png", optimize=True)

    # Secondary: transparent; crop the empty margin, keep the aspect ratio.
    secondary = crop_transparent(Image.open(SRC / "hruna-logo-secondary-master.png").convert("RGBA"))
    to_height(secondary, 512).save(PUB / "hruna-logo-secondary.png", optimize=True)

    # Dress line-art, both colourways.
    dress = crop_transparent(Image.open(SRC / "hruna-dress-lineart-burgundy-master.png").convert("RGBA"))
    to_height(dress, 800).save(PUB / "hruna-dress-lineart.png", optimize=True)
    to_height(dress, 120).save(EMAIL / "hruna-dress-lineart-120.png", optimize=True)
    # The cream file carries a faint glow far out in its alpha; keep everything above a whisper of it
    # (alpha > 8) plus a small margin so the soft edge is not clipped.
    cream = crop_transparent(Image.open(SRC / "hruna-dress-lineart-cream-master.png").convert("RGBA"), threshold=8, pad_frac=0.02)
    to_height(cream, 800).save(PUB / "hruna-dress-lineart-cream.png", optimize=True)

    # Icons from the secondary mark. Small sizes give the mark a little more of the tile so it stays
    # legible at 16px.
    for name, px, frac in [
        ("android-chrome-512x512.png", 512, 0.72),
        ("android-chrome-192x192.png", 192, 0.72),
        ("favicon-32x32.png", 32, 0.80),
        ("favicon-16x16.png", 16, 0.84),
    ]:
        icon(secondary, px, frac, rounded=True).save(ICONS / name, optimize=True)
    icon(secondary, 180, 0.66, rounded=False).save(ICONS / "apple-touch-icon.png", optimize=True)
    ico = [icon(secondary, 48, 0.80, True), icon(secondary, 16, 0.84, True), icon(secondary, 32, 0.80, True)]
    ico[0].save(ICONS / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=ico[1:])

    for src, dst in [
        ("favicon.ico", ROOT / "app" / "favicon.ico"),
        ("android-chrome-512x512.png", ROOT / "app" / "icon.png"),
        ("apple-touch-icon.png", ROOT / "app" / "apple-icon.png"),
    ]:
        shutil.copyfile(ICONS / src, dst)

    for p in sorted([*PUB.glob("*.png"), *EMAIL.glob("*.png"), *ICONS.glob("*.*")]):
        if p.suffix in (".png", ".ico"):
            im = Image.open(p)
            print(f"{p.relative_to(ROOT)}  {im.size[0]}x{im.size[1]} {im.mode}  {p.stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()
