"""
Render every FontAwesome icon used on the site to a transparent white PNG mask.

Workflow:
    1. Download FA 6.5.0 Solid + Brands TTF files into Image/.fonts/
    2. Render each required glyph as a white-on-transparent PNG (256x256)
       into Image/icons/<icon-name>.png
    3. Rewrite all <i class="fas fa-XYZ"></i> / <i class="fab fa-XYZ"></i>
       occurrences in Страници/*.html into <i class="fa-img fa-img-XYZ"></i>.

The CSS supplied separately (see Стил/style.css block ".fa-img*") uses
mask-image so that the parent element's `color` continues to colourise the
icon exactly as the original FontAwesome <i> tag did.

Re-runnable.  Reports any unmatched <i> instances at the end.
"""

from __future__ import annotations

import re
import sys
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICONS_DIR = ROOT / "Image" / "icons"
FONTS_DIR = ROOT / "Image" / ".fonts"
PAGES_DIR = ROOT / "Страници"

ICONS_DIR.mkdir(parents=True, exist_ok=True)
FONTS_DIR.mkdir(parents=True, exist_ok=True)

RENDER_SIZE = 256        # output canvas
GLYPH_FRAC = 0.78        # how much of the canvas the glyph occupies (height)
FILL_COLOUR = (255, 255, 255, 255)  # white mask; colour comes from CSS

FA_VERSION = "6.5.0"
CDN = f"https://cdnjs.cloudflare.com/ajax/libs/font-awesome/{FA_VERSION}/webfonts/"
SOLID_FONT = FONTS_DIR / "fa-solid-900.ttf"
BRANDS_FONT = FONTS_DIR / "fa-brands-400.ttf"

# Verified FontAwesome 6.5.0 Free codepoints for the icons used in this project
ICONS: dict[str, tuple[str, str]] = {
    # name : (style, unicode char)
    # --- solid ---
    "apple-alt":            ("solid", "\uf5d1"),
    "bars":                 ("solid", "\uf0c9"),
    "calendar-alt":         ("solid", "\uf073"),
    "calendar-week":        ("solid", "\uf784"),
    "check":                ("solid", "\uf00c"),
    "check-circle":         ("solid", "\uf058"),
    "check-double":         ("solid", "\uf560"),
    "clipboard-list":       ("solid", "\uf46d"),
    "clock":                ("solid", "\uf017"),
    "crown":                ("solid", "\uf521"),
    "dumbbell":             ("solid", "\uf44b"),
    "edit":                 ("solid", "\uf044"),
    "envelope":             ("solid", "\uf0e0"),
    "envelope-open":        ("solid", "\uf2b6"),
    "exclamation-triangle": ("solid", "\uf071"),
    "eye":                  ("solid", "\uf06e"),
    "eye-slash":            ("solid", "\uf070"),
    "heartbeat":            ("solid", "\uf21e"),
    "home":                 ("solid", "\uf015"),
    "inbox":                ("solid", "\uf01c"),
    "key":                  ("solid", "\uf084"),
    "list":                 ("solid", "\uf03a"),
    "lock":                 ("solid", "\uf023"),
    "map-marker-alt":       ("solid", "\uf3c5"),
    "phone":                ("solid", "\uf095"),
    "right-to-bracket":     ("solid", "\uf2f6"),
    "save":                 ("solid", "\uf0c7"),
    "search":               ("solid", "\uf002"),
    "shield-alt":           ("solid", "\uf3ed"),
    "sign-in-alt":          ("solid", "\uf2f6"),
    "sign-out-alt":         ("solid", "\uf2f5"),
    "spa":                  ("solid", "\uf5bb"),
    "times":                ("solid", "\uf00d"),
    "trash-alt":            ("solid", "\uf2ed"),
    "user":                 ("solid", "\uf007"),
    "user-circle":          ("solid", "\uf2bd"),
    "user-edit":            ("solid", "\uf4ff"),
    "user-plus":            ("solid", "\uf234"),
    "user-shield":          ("solid", "\uf505"),
    "user-slash":           ("solid", "\uf506"),
    "user-tie":             ("solid", "\uf508"),
    "users":                ("solid", "\uf0c0"),
    # --- brands ---
    "instagram":            ("brands", "\uf16d"),
    "telegram":             ("brands", "\uf2c6"),
    "vk":                   ("brands", "\uf189"),
}


def download(url: str, dst: Path) -> None:
    if dst.exists() and dst.stat().st_size > 10_000:
        return
    print(f"[fetch] {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as resp, open(dst, "wb") as f:
        f.write(resp.read())
    print(f"        -> {dst} ({dst.stat().st_size:,} bytes)")


def render_icon(name: str, style: str, char: str) -> Path:
    font_path = SOLID_FONT if style == "solid" else BRANDS_FONT
    font = ImageFont.truetype(str(font_path), int(RENDER_SIZE * GLYPH_FRAC))

    img = Image.new("RGBA", (RENDER_SIZE, RENDER_SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    bbox = draw.textbbox((0, 0), char, font=font)
    glyph_w = bbox[2] - bbox[0]
    glyph_h = bbox[3] - bbox[1]
    x = (RENDER_SIZE - glyph_w) // 2 - bbox[0]
    y = (RENDER_SIZE - glyph_h) // 2 - bbox[1]
    draw.text((x, y), char, font=font, fill=FILL_COLOUR)

    out = ICONS_DIR / f"{name}.png"
    img.save(out, format="PNG", optimize=True)
    return out


def render_all() -> None:
    download(CDN + "fa-solid-900.ttf", SOLID_FONT)
    download(CDN + "fa-brands-400.ttf", BRANDS_FONT)

    print(f"[render] {len(ICONS)} icons -> {ICONS_DIR}")
    for name, (style, char) in ICONS.items():
        path = render_icon(name, style, char)
        size = path.stat().st_size
        print(f"  - {name:<22}  ({size:,} bytes)")


# Replacements:
#   <i class="fas fa-XYZ"></i>           -> <i class="fa-img fa-img-XYZ"></i>
#   <i class="fab fa-XYZ"></i>           -> <i class="fa-img fa-img-XYZ"></i>
#   <i class="fas fa-XYZ fa-extra"></i>  -> <i class="fa-img fa-img-XYZ fa-extra"></i>
RE_FA_TAG = re.compile(
    r'<i\s+class="(?:fas|fab)\s+fa-([a-z0-9-]+)((?:\s+[^"]+)?)"\s*>\s*</i>',
    re.IGNORECASE,
)


def rewrite_html() -> tuple[int, list[str]]:
    """Return (replacements_done, unmatched_tags)."""
    total = 0
    unmatched: list[str] = []
    known = set(ICONS.keys())

    def _sub(m: re.Match[str]) -> str:
        nonlocal total
        name = m.group(1)
        extra = (m.group(2) or "").strip()
        if name not in known:
            unmatched.append(f"  ! unknown icon: fa-{name}")
            return m.group(0)
        total += 1
        cls = f"fa-img fa-img-{name}"
        if extra:
            cls += " " + extra
        return f'<i class="{cls}"></i>'

    for html_path in sorted(PAGES_DIR.glob("*.html")):
        text = html_path.read_text(encoding="utf-8")
        new = RE_FA_TAG.sub(_sub, text)
        if new != text:
            html_path.write_text(new, encoding="utf-8")
            print(f"[html ] updated: {html_path.name}")

        # Detect any remaining <i class="fas|fab ...">...</i> we missed
        for leftover in re.finditer(
            r'<i\s+class="(?:fas|fab)\b[^"]*"\s*>[^<]*</i>',
            new,
            re.IGNORECASE,
        ):
            unmatched.append(f"  ? skipped in {html_path.name}: {leftover.group(0)}")

    return total, unmatched


if __name__ == "__main__":
    try:
        render_all()
    except Exception as exc:
        print(f"[error] rendering failed: {exc}", file=sys.stderr)
        raise

    n, leftover = rewrite_html()
    print(f"\n[done ] replaced {n} <i> tags")
    if leftover:
        print("[warn] leftover / unmatched FA usages:")
        for line in leftover:
            print(line)
