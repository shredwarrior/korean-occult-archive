"""Raster brand assets from the real mark and fonts (headless Edge), so they always match the site.

  py tools/brand_assets.py      → static/img/icons/{apple-touch-icon,icon-192,icon-512,icon-maskable-512}.png,
                                  static/favicon.ico (16/32/48), static/img/og.jpg (1200×630 share image)
Run after changing the mark in build.cjs (the SVG is taken from dist/img/favicon.svg, so build first).
"""
import pathlib, subprocess, tempfile, base64
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
FAV = (ROOT / "dist/img/favicon.svg").read_text(encoding="utf-8")
HERO = base64.b64encode((ROOT / "static/img/hero.webp").read_bytes()).decode()
ICONS = ROOT / "static/img/icons"; ICONS.mkdir(parents=True, exist_ok=True)
tmp = pathlib.Path(tempfile.mkdtemp())


def shot(html, w, h, out):
    f = tmp / "page.html"; f.write_text(html, encoding="utf-8")
    subprocess.run([EDGE, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=1", f"--window-size={w},{h}",
                    "--virtual-time-budget=8000", f"--screenshot={out}", f.as_uri()], check=True, capture_output=True)
    return Image.open(out).convert("RGB").crop((0, 0, w, h))


def icon(size, pad=0.0):
    # the favicon SVG already sits on its dark tile; pad shrinks it for maskable icons (safe zone)
    html = f"""<html><body style="margin:0;background:#0d1210;display:grid;place-items:center;width:{size}px;height:{size}px;overflow:hidden">
<div style="width:{size * (1 - pad)}px;height:{size * (1 - pad)}px">{FAV.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>"""
    return shot(html, size, size, tmp / f"i{size}.png")


icon(180).save(ICONS / "apple-touch-icon.png")
icon(192).save(ICONS / "icon-192.png")
big = icon(512); big.save(ICONS / "icon-512.png")
icon(512, .28).save(ICONS / "icon-maskable-512.png")
big.save(ROOT / "static/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])

mark = FAV.split("</rect>")[-1] if "</rect>" in FAV else FAV
mark = FAV.replace('<rect x="-6" y="-6" width="112" height="112" rx="18" fill="#0d1210"/>', '').replace('<svg ', '<svg width="120" height="120" ')
og = f"""<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hahmlet:wght@200;300&display=swap"></head>
<body style="margin:0;width:1200px;height:630px;overflow:hidden;background:#0d1210 url(data:image/webp;base64,{HERO}) 70% 50%/cover;font-family:Hahmlet;color:#ece6d6">
<div style="position:absolute;inset:0;background:radial-gradient(ellipse 62% 80% at 50% 50%,#0d1210ee 0%,#0d1210bb 50%,#0d121055 85%)"></div>
<div style="position:relative;height:100%;display:grid;place-items:center;text-align:center">
<div>{mark}<div style="font-weight:200;font-size:76px;line-height:1.05;margin-top:34px;letter-spacing:-.01em">Korean Occult Archive</div>
<div style="font-weight:300;font-size:30px;color:#cdb98d;margin-top:18px">한국의 괴담과 민속</div>
<div style="font-weight:300;font-size:24px;color:#c9c3b2;margin-top:26px">An illustrated field guide to Korean ghosts, gods, monsters and curses</div></div></div></body></html>"""
shot(og, 1200, 630, tmp / "og.png").save(ROOT / "static/img/og.jpg", quality=86, optimize=True, progressive=True)
print("icons, favicon.ico and og.jpg written")
