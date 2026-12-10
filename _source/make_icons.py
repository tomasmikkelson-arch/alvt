# -*- coding: utf-8 -*-
"""Іконки сайту і обкладинки для соцмереж. Потрібні playwright + Chrome і шрифт Onest.
Запуск: python3 _source/make_icons.py /шлях/до/Onest.ttf"""
import asyncio, os, sys
from playwright.async_api import async_playwright
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.argv += [""] if len(sys.argv) < 2 else []
FONT = sys.argv[1]
sys.argv = sys.argv[:1]
import build  # noqa: E402  (дає LOGO_UA, MARK_UP, MARK_LO)

UP, LO = build.MARK_UP, build.MARK_LO
INK, BLUE = "#272A36", "#3B4AF0"

def mark(fill_lo=INK, fill_up=BLUE, pad=0):
    return f'<svg viewBox="{-pad} {-pad} {104 + 2 * pad} {165 + 2 * pad}" xmlns="http://www.w3.org/2000/svg"><path fill="{fill_lo}" d="{LO}"/><path fill="{fill_up}" d="{UP}"/></svg>'

def square(size, bg, fg_lo, fg_up, h):
    return f'''<div style="width:{size}px;height:{size}px;background:{bg};display:grid;place-items:center">
<div style="height:{h}px;aspect-ratio:104/165">{mark(fg_lo, fg_up)}</div></div>'''

def og(lang):
    logo = build.LOGO_UA if lang == "uk" else build.LOGO_EN.replace("<b>", '<b style="font:500 46px/1.02 Onest;letter-spacing:-.02em;color:#fff">')
    a, b = ("Обʼєднані", "заради життя") if lang == "uk" else ("United", "for life")
    return f'''<div style="width:1200px;height:630px;background:{BLUE};position:relative;overflow:hidden;font-family:Onest;color:#fff">
<svg viewBox="-1 -1 106 167" style="position:absolute;right:88px;top:44px;height:542px;overflow:visible" xmlns="http://www.w3.org/2000/svg">
<path d="{UP}" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.75)" stroke-width=".4"/>
<path d="{LO}" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.75)" stroke-width=".4"/></svg>
<div class="lg" style="position:absolute;left:72px;top:64px;height:96px;display:flex;align-items:center;gap:14px;color:#fff">{logo}</div>
<div style="position:absolute;left:72px;bottom:64px;font-weight:500;font-size:104px;line-height:.98;letter-spacing:-.04em">{a}<br><span style="color:#DADCEB">{b}</span></div>
</div>'''

import base64
_F = base64.b64encode(open(FONT, "rb").read()).decode()
CSS = f'''<style>@font-face{{font-family:Onest;src:url(data:font/ttf;base64,{_F});font-weight:100 900}}
html,body{{margin:0;background:transparent}} svg{{display:block}}
.lg svg{{height:96px;width:auto;fill:#fff}} .lg .wm,.lg .mk-up{{fill:#fff}} .lg path{{fill:#fff}}</style>'''

async def shot(pg, html, w, h, out, transparent=False):
    await pg.set_viewport_size({"width": w, "height": h})
    await pg.set_content("<!DOCTYPE html><html><head><meta charset=utf-8>" + CSS + "</head><body>" + html + "</body></html>")
    await pg.wait_for_timeout(300)
    await pg.screenshot(path=out, omit_background=transparent, clip={"x": 0, "y": 0, "width": w, "height": h})

async def main():
    A = os.path.join(ROOT, "assets"); O = os.path.join(ROOT, "img", "og")
    os.makedirs(A, exist_ok=True); os.makedirs(O, exist_ok=True)
    with open(os.path.join(A, "favicon.svg"), "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-31 -2 166 169"><style>.lo{{fill:{INK}}}@media (prefers-color-scheme:dark){{.lo{{fill:#fff}}}}</style>'
                f'<path class="lo" d="{LO}"/><path fill="{BLUE}" d="{UP}"/></svg>')
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await b.new_page()
        await shot(pg, square(180, "#FFFFFF", INK, BLUE, 132), 180, 180, os.path.join(A, "apple-touch-icon.png"))
        await shot(pg, square(192, "#FFFFFF", INK, BLUE, 150), 192, 192, os.path.join(A, "icon-192.png"))
        await shot(pg, square(512, "#FFFFFF", INK, BLUE, 400), 512, 512, os.path.join(A, "icon-512.png"))
        await shot(pg, square(512, BLUE, "#FFFFFF", "#DADCEB", 300), 512, 512, os.path.join(A, "icon-maskable-512.png"))
        await shot(pg, square(512, "#FFFFFF", INK, BLUE, 420), 512, 512, os.path.join(A, "logo-512.png"))
        await shot(pg, square(64, "#FFFFFF", INK, BLUE, 58), 64, 64, "/tmp/fav64.png", transparent=False)
        for lang in ("uk", "en"):
            png = f"/tmp/og-{lang}.png"
            await shot(pg, og(lang), 1200, 630, png)
            Image.open(png).convert("RGB").save(os.path.join(O, f"og-default-{lang}.jpg"), "JPEG", quality=88, optimize=True, progressive=True)
        await b.close()
    fav = Image.open("/tmp/fav64.png").convert("RGBA")
    fav.save(os.path.join(ROOT, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])

asyncio.run(main())
