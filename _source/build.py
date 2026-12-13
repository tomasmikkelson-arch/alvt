# -*- coding: utf-8 -*-
"""Збирає статичний сайт у dist/. Запуск: python3 src/build.py"""
import html, os, re, shutil, json, sys
from datetime import date
from data import *
import seo
seo.configure("--prod" in sys.argv)

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, "..")
E = html.escape
MONTHS = ["січня","лютого","березня","квітня","травня","червня","липня","серпня","вересня","жовтня","листопада","грудня"]

def fdate(s):
    y, m, d_ = map(int, s.split("-")); return f"{d_} {MONTHS[m-1]} {y}"

def clean(s):
    s = s.replace(" — ", " – ").replace("—", "–").replace("·", "")
    return s

# ---------- svg ----------
MARK_LO = "M95.1,85.4h0s-38.2,38.1-38.2,38.1h-9.8L8.8,85.3h0s-8.8,6-8.8,6v23.7c.7,1.6,1.2,3,1.9,4.5l44.8,44.8c.9,0,9.6,0,10.5,0l44.8-44.8c.7-1.6,1.2-3,1.9-4.5v-23.7l-8.8-6Z"
MARK_UP = "M57.2,0C57.1,0,46.9,0,46.7,0L0,68.8l8.8,6,40.8-17.2c0,0,4.7,0,4.8,0l40.8,17.2,8.8-6L57.2,0Z"
WORD = ["M157.3,37h12.4l16.3,37.5v2.3h-10.8l-2.6-6.5h-18.1l-2.6,6.5h-10.5v-2.3l16-37.5ZM158.1,61.3h10.8l-5-12.2h-.9l-4.9,12.2Z",
"M188.4,67.2c.4,0,1.1.1,1.6.1,1.4,0,2.6-.6,2.7-3.2l.6-17.9h27.2v30.6h-10.3v-21.1h-7.5l-.2,9.1c-.2,7.1-3.4,12.4-9.1,12.4s-3.2-.2-5-.4v-9.6Z",
"M228.9,46.2h10.3v7.8h4c10.2,0,15.6,4.8,15.6,11.4s-5.4,11.4-15.6,11.4h-14.3v-30.6ZM243.6,62.7h-4.4v5.4h4.4c3.1,0,4.4-1.2,4.4-2.7s-1.3-2.7-4.4-2.7Z",
"M293.3,76.8h-10.3v-9.2h-3.7l-6.1,9.2h-10.8v-1.3l7.3-9.7c-4-1.9-6.2-5-6.2-8.8,0-6.6,5.8-10.7,15.6-10.7h14.3v30.6ZM283,61v-6.1h-4.4c-3.1,0-4.4,1.5-4.4,3.1s1.3,3.1,4.4,3.1h4.4Z",
"M321.9,65.4h-9.8v11.4h-10.3v-30.6h10.3v10.8h9.8v-10.8h10.3v30.6h-10.3v-11.4Z",
"M372.4,64.6v2c-1.6,5.8-8.2,11-16.7,11s-16.9-6.2-16.9-16,7.2-16,16.9-16,15.1,5.1,16.7,11v2h-10.8c-1-2.1-3.1-3.3-5.9-3.3-3.9,0-6.5,2.4-6.5,6.4s2.6,6.4,6.5,6.4,4.9-1.2,5.9-3.3h10.8Z",
"M145.9,102.3h22.3c8.2,0,14.3,4.3,14.3,11.1s-1.7,6-4.3,8v.6c3.1,2,5.1,5,5.1,8.6,0,7-6.2,11.4-14.4,11.4h-23v-39.8ZM156.3,111.3v6.1h11.9c2.3,0,3.9-1.2,3.9-3.1s-1.5-3-3.9-3h-11.9ZM156.3,126.5v6.5h12.6c2.3,0,3.9-1.2,3.9-3.3s-1.5-3.2-3.9-3.2h-12.6Z",
"M222.9,130.6v2c-1.9,5.8-8.3,10.3-16.7,10.3s-16.9-6.2-16.9-16,7.2-16,16.9-16,15.3,5,16.7,13v4.4h-23.1c.5,3.4,2.9,5.4,6.4,5.4s4.7-.9,5.9-2.9h10.8ZM200.4,122.7h11.6c-1-2.1-2.9-3.4-5.8-3.4s-4.8,1.2-5.8,3.4Z",
"M246.4,142.1h-10.3v-21.1h-9.3v-9.6h28.8v9.6h-9.2v21.1Z",
"M293.1,130.6v2c-1.9,5.8-8.3,10.3-16.7,10.3s-16.9-6.2-16.9-16,7.2-16,16.9-16,15.3,5,16.7,13v4.4h-23.1c.5,3.4,2.9,5.4,6.4,5.4s4.7-.9,5.9-2.9h10.8ZM270.6,122.7h11.6c-1-2.1-2.9-3.4-5.8-3.4s-4.8,1.2-5.8,3.4Z",
"M299.8,111.5h10.3v2.9c2.3-2.3,5.5-3.7,9.1-3.7,7.9,0,13.7,6.2,13.7,16s-5.8,16-13.7,16-6.8-1.3-9.1-3.6v12.4h-10.3v-40.1ZM309.7,126.8c0,4,2.5,6.4,6.4,6.4s6.4-2.4,6.4-6.4-2.5-6.4-6.4-6.4-6.4,2.4-6.4,6.4Z",
"M371,142.1h-10.3v-2.9c-2.4,2.3-5.5,3.6-9.1,3.6-7.9,0-13.7-6.2-13.7-16s5.8-16,13.7-16,6.7,1.3,9.1,3.7v-2.9h10.3v30.6ZM361,126.8c0-4-2.5-6.4-6.4-6.4s-6.4,2.4-6.4,6.4,2.5,6.4,6.4,6.4,6.4-2.4,6.4-6.4Z",
"M399.5,130.6h-9.8v11.4h-10.3v-30.6h10.3v10.8h9.8v-10.8h10.3v30.6h-10.3v-11.4Z",
"M423.3,97.8c3.2,0,5.2,2,5.2,5.2s-2,5.2-5.2,5.2-5.3-2-5.3-5.2,2.1-5.2,5.3-5.2ZM418.2,111.5h10.3v30.6h-10.3v-30.6Z",
"M436.8,111.5h14.3c8.9,0,15.5,3.2,15.5,8.8s-2,5-4.6,6.2v.6c2.5.9,5,2.9,5,5.9,0,5.3-5.8,9.2-15.6,9.2h-14.6v-30.6ZM451.7,119.8h-4.6v4.2h5.4c2.1,0,3.3-.9,3.3-2.1s-1.5-2.1-4.1-2.1ZM452.9,129.5h-5.8v4.2h4.7c2.9,0,4.4-.7,4.4-2.1s-1.3-2.1-3.4-2.1Z"]

def ic(name):
    P = {
     "arrow": '<path d="M5 12h14M13 6l6 6-6 6"/>',
     "chev": '<path d="m6 9 6 6 6-6"/>',
     "back": '<path d="M19 12H5M11 18l-6-6 6-6"/>',
     "out": '<path d="M7 17 17 7M8 7h9v9"/>',
     "copy": '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
     "x": '<path d="M18 6 6 18M6 6l12 12"/>',
     "play": '<path d="M7 4v16l13-8z" fill="currentColor" stroke="none"/>',
     "heart": '<path stroke-width="2" d="M12 20c-.3 0-.5-.1-.7-.2C8.8 17.9 3.5 14 3.5 9.4c0-2.6 2-4.6 4.4-4.6 1.7 0 3.2.9 4.1 2.3.9-1.4 2.4-2.3 4.1-2.3 2.4 0 4.4 2 4.4 4.6 0 4.6-5.3 8.5-7.8 10.4-.2.1-.4.2-.7.2Z"/>',
     "link": '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
     "cal": '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
     "clock": '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
     "mail": '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 5.5 8-5.5"/>',
     "phone": '<path d="M6.6 3.5h2.6l1.5 4.2-2 1.4a11.5 11.5 0 0 0 6.2 6.2l1.4-2 4.2 1.5v2.6a2 2 0 0 1-2.1 2A15.8 15.8 0 0 1 4.5 5.6a2 2 0 0 1 2.1-2.1Z"/>',
     "down": '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
     "file": '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    }[name]
    return f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{P}</svg>'


from data_en import *
MONTHS_EN = ["January","February","March","April","May","June","July","August","September","October","November","December"]
def fdate_en(s):
    y, m, d_ = map(int, s.split("-")); return f"{MONTHS_EN[m-1]} {d_}, {y}"

def L(uk, en):
    """inline text in both languages (already escaped)"""
    return f'<span class="lu">{uk}</span><span class="le" lang="en">{en}</span>'
def LE(uk, en): return L(E(clean(uk)), E(en))
def LB(uk, en, tag="div", cls="", attrs=""):
    c = (" " + cls) if cls else ""
    return f'<{tag} class="lu{c}" {attrs}>{uk}</{tag}><{tag} class="le{c}" lang="en" {attrs}>{en}</{tag}>'
def DT(s): return L(fdate(s), fdate_en(s))

MARK_UP_CLS = f'<path class="mk-up" d="{MARK_UP}"/>'
LOGO_UA = ('<svg viewBox="0 0 467 164.4" aria-hidden="true">'
           f'<path class="wm" d="{MARK_LO}"/>{MARK_UP_CLS}' + "".join(f'<path class="wm" d="{p}"/>' for p in WORD) + "</svg>")
LOGO_EN = f'<svg viewBox="0 0 104 165" aria-hidden="true"><path class="wm" d="{MARK_LO}"/>{MARK_UP_CLS}</svg><b>Veterans<br>Alliance</b>'
LOGO = f'<span class="lu">{LOGO_UA}</span><span class="le logo-en">{LOGO_EN}</span>'
MARK_SMALL = f'<svg viewBox="0 0 104 165" aria-hidden="true"><path fill="currentColor" d="{MARK_LO}"/><path fill="#3B4AF0" d="{MARK_UP}"/></svg>'
_ISY = open(os.path.join(HERE, "static", "isychenko.svg")).read()
ISY = '<svg class="isy-logo" viewBox="0 0 1993 177" aria-hidden="true">' + "".join(f'<path d="{d}"/>' for d in re.findall(r'<path[^>]*?\sd="([^"]+)"', _ISY)) + '</svg>'
FAV = "data:image/svg+xml," + f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='-30 -2 164 168'><path fill='#272A36' d='{MARK_LO}'/><path fill='#3B4AF0' d='{MARK_UP}'/></svg>".replace("#", "%23")

# ---------- images ----------
# Фото з панелі керування лежать у img/up/ (IMG[key] = "@up/<файл>"), решта в img/<key>.webp.
def rel(key):
    v = IMG.get(key, "")
    return "img/" + v[1:] if v.startswith("@") else "img/" + key + ".webp"
def abs_path(key): return os.path.join(DIST, rel(key))
def orig(key):
    v = IMG.get(key, "")
    return rel(key) if v.startswith("@") else ORIG + v
def variant(key, t):
    r = rel(key); return r.rsplit(".", 1)[0] + f"-{t}.webp"
def make_variants(key):
    """Для завантажених фото: зменшені копії 480 і 960 px у WebP для телефонів."""
    p = abs_path(key)
    if not IMG.get(key, "").startswith("@") or not os.path.exists(p): return
    from PIL import Image, ImageOps
    im = None
    for t in (480, 960):
        out = os.path.join(DIST, variant(key, t))
        if os.path.exists(out): continue
        if im is None:
            im = ImageOps.exif_transpose(Image.open(p)); im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
        if im.size[0] <= t: continue
        c = im.copy(); c.thumbnail((t, t * 4)); c.save(out, "WEBP", quality=86, method=5)
def img_src(key, R):
    return (R + rel(key)) if os.path.exists(abs_path(key)) else orig(key)
_DIMS = {}
def ratio(key):
    if key not in _DIMS:
        try:
            from PIL import Image, ImageOps
            w, h = ImageOps.exif_transpose(Image.open(abs_path(key))).size; _DIMS[key] = w / h
        except Exception:
            _DIMS[key] = 1.5
    return _DIMS[key]
_WH = {}
def dims(key):
    if key not in _WH:
        try:
            from PIL import Image, ImageOps
            _WH[key] = ImageOps.exif_transpose(Image.open(abs_path(key))).size
        except Exception:
            _WH[key] = None
    return _WH[key]
def srcset(key, R, sizes):
    if not os.path.exists(abs_path(key)): return ""
    make_variants(key)
    w = dims(key)[0] if dims(key) else 2000
    parts = [f"{R}{variant(key, t)} {t}w" for t in (480, 960) if os.path.exists(os.path.join(DIST, variant(key, t)))]
    if not parts: return ""
    parts.append(f"{R}{rel(key)} {w}w")
    return f' srcset="{", ".join(parts)}" sizes="{sizes}"'

def media(key, R, alt="", cls="", eager=False, extra="", mode=None, sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 640px"):
    """mode: None (css box, cover), "natural" (box takes the photo's own ratio, no crop),
    "fit" (css box, whole photo shown over a blurred copy), "auto" (fit for portrait-ish photos, else cover)"""
    if key in ALT: alt = (ALT[key].get("uk") if LANG == "uk" else ALT[key].get("en")) or ALT[key].get("uk") or alt
    elif LANG == "en" and alt in ALT_EN: alt = ALT_EN[alt]
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    r = ratio(key); style = ""; bg = ""
    if mode == "natural":
        style = f' style="aspect-ratio:{r:.4f}"'
    if mode == "fit" or (mode == "auto" and r < 1.4):
        cls += " fit"
        small = f"{R}img/{key}-480.webp" if os.path.exists(os.path.join(DIST, "img", key + "-480.webp")) else img_src(key, R)
        bg = f'<img class="bg" src="{small}" alt="" aria-hidden="true" loading="lazy" decoding="async">'
    wh = dims(key)
    wh = f' width="{wh[0]}" height="{wh[1]}"' if wh else ""
    return (f'<div class="media {cls}"{style} {extra}>{bg}<img src="{img_src(key, R)}"{srcset(key, R, sizes)}{wh} data-orig="{orig(key)}" '
            f'alt="{E(alt)}" {load} decoding="async"></div>')

DIR_IC = {
 "mizhnarodna-spivpracya": '<circle cx="12" cy="12" r="8.75"/><ellipse cx="12" cy="12" rx="3.75" ry="8.75"/><path d="M3.6 9h16.8M3.6 15h16.8"/>',
 "stiykist-ta-vidnovlennya": '<path d="M2.5 19.25 9 8.75l3.75 6 2.5-3.5 6.25 8z"/><path d="m7.1 11.8 1.9 1.45 1.6-1.1"/><circle cx="17.5" cy="5.25" r="1.75"/>',
 "rozvytok-lyudskoho-kapitalu": '<path d="M12 7.25C10 5.75 7 5.25 3.25 5.75v12.5c3.75-.5 6.75 0 8.75 1.5 2-1.5 5-2 8.75-1.5V5.75C17 5.25 14 5.75 12 7.25Z"/><path d="M12 7.25v12.5"/>',
 "biz": '<rect x="3" y="7.25" width="18" height="12.5" rx="2.25"/><path d="M8.75 7.25V5.5a1.5 1.5 0 0 1 1.5-1.5h3.5a1.5 1.5 0 0 1 1.5 1.5v1.75M3 12.5h18M10.75 12.5v1.75h2.5V12.5"/>',
 "humanitarna-dopomoha": '<path d="M12 12.25 8.9 9.2a2.2 2.2 0 0 1 3.1-3.1 2.2 2.2 0 0 1 3.1 3.1Z"/><path d="M2.75 15.25h2.75l3.25 2h3.5a1.4 1.4 0 0 1 0 2.8H8.5"/><path d="m12.4 20 5.35-2.45a1.45 1.45 0 0 1 1.55 2.4L14 22.25H6.75l-4-1.5"/>',
}
def dir_icon(slug): return f'<svg class="dic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{DIR_IC[slug]}</svg>'
SOC = {
 "facebook": '<path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.5V21z"/>',
 "instagram": '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3.9" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="17.1" cy="6.9" r="1.1" fill="currentColor"/>',
 "linkedin": '<path fill="currentColor" d="M4.5 9h3v11h-3zM6 3.8a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4zM10 9h2.9v1.5c.4-.8 1.5-1.7 3.1-1.7 3.2 0 3.8 2.1 3.8 4.8V20h-3v-5.6c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9V20H10z"/>',
}
SOC.update({
 "youtube": '<path fill="currentColor" d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z"/>',
 "telegram": '<path fill="currentColor" d="M20.7 4.3 2.9 11.2c-1.2.5-1.2 1.2-.2 1.5l4.6 1.4 1.7 5.3c.2.6.4.8.9.8.4 0 .6-.2.9-.4l2.2-2.2 4.6 3.4c.8.5 1.4.2 1.6-.8l3-14.1c.3-1.3-.5-1.8-1.5-1.4zM9.5 14.3l8.4-7.6-6.7 8.6-.3 3.2z"/>',
 "tiktok": '<path fill="currentColor" d="M16.6 3h-3.2v12.4a2.8 2.8 0 1 1-2-2.7V9.5a6 6 0 1 0 5.2 5.9V9.1a7.6 7.6 0 0 0 4.4 1.4V7.3a4.4 4.4 0 0 1-4.4-4.3z"/>',
 "x": '<path fill="currentColor" d="M17.8 3h3.1l-6.8 7.8 8 10.2h-6.3l-4.9-6.4L5.3 21H2.2l7.3-8.3L1.8 3h6.4l4.4 5.9zm-1.1 16.2h1.7L7.4 4.7H5.6z"/>',
 "threads": '<path fill="currentColor" d="M16.6 11.2c-.1-.1-.2-.1-.3-.2-.2-2.9-1.8-4.6-4.5-4.6-1.6 0-3 .7-3.8 2l1.5 1c.6-.9 1.5-1.1 2.3-1.1 1 0 1.7.3 2.1.9.3.4.5 1 .6 1.7-.8-.1-1.7-.2-2.6-.1-2.6.2-4.3 1.7-4.2 3.8.1 1.1.6 2 1.5 2.6.8.5 1.8.7 2.8.7 1.4-.1 2.5-.6 3.2-1.6.6-.7.9-1.7 1-2.9.7.4 1.2.9 1.4 1.6.5 1.1.5 3-1 4.5-1.3 1.3-2.9 1.9-5.3 1.9-2.6 0-4.6-.9-5.9-2.5C4.3 17.4 3.7 15.1 3.6 12c.1-3.1.7-5.4 1.9-6.9C6.8 3.5 8.8 2.7 11.4 2.6c2.6 0 4.6.9 6 2.5.7.8 1.2 1.8 1.5 3l1.8-.5c-.4-1.4-1-2.7-1.9-3.7C17 1.9 14.6.8 11.4.8 8.2.8 5.8 1.9 4.2 3.9 2.8 5.7 2 8.4 1.9 12c.1 3.6.9 6.3 2.3 8.1 1.6 2 4 3.1 7.2 3.1 2.8 0 4.8-.8 6.4-2.4 2.1-2.1 2.1-4.8 1.4-6.4-.5-1.2-1.4-2.1-2.6-2.7zm-4.4 4.2c-1.1.1-2.2-.4-2.3-1.4 0-.7.5-1.6 2.5-1.7.8 0 1.5 0 2.1.2-.2 2.4-1.3 2.9-2.3 2.9z"/>',
 "whatsapp": '<path fill="currentColor" d="M12 2.2a9.8 9.8 0 0 0-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 17.9a8.1 8.1 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3a8.1 8.1 0 1 1 6.7 3.6zm4.5-6.1c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.6.3 2.7 2.7 0 0 0-.9 2c0 1.2.9 2.4 1 2.5.1.2 1.7 2.7 4.2 3.7 1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.5-.2z"/>',
})
SOC_NAMES = {"facebook": "Facebook", "instagram": "Instagram", "linkedin": "LinkedIn", "youtube": "YouTube", "telegram": "Telegram", "tiktok": "TikTok", "x": "X", "threads": "Threads", "whatsapp": "WhatsApp"}
def socials(cls="soc"):
    return f'<div class="{cls}">' + "".join(f'<a href="{x["url"]}" rel="noopener" aria-label="{SOC_NAMES.get(x["type"], x["type"])}"><svg viewBox="0 0 24 24" aria-hidden="true">{SOC[x["type"]]}</svg></a>' for x in SOCIALS if x.get("type") in SOC) + "</div>"

def u_news(n, R): return f"{R}novyny/{n['slug']}.html"
def u_dir(dd, R): return f"{R}napryamky/{dd['slug']}.html"
def den(dd): return DIRECTIONS_EN[dd["slug"]]
def nen(n): return NEWS_EN[n["slug"]]
# англійські відповідники для alt, які за замовчуванням беруться з українських назв
ALT_EN = {n["title"]: NEWS_EN[n["slug"]]["title"] for n in NEWS}
ALT_EN.update({"Альянс Ветеранів": "Veterans Alliance", "Ветерани-учасники програми адаптивного гірськолижного спорту на схилі": "Veterans in the adaptive skiing programme on the slope"})
ALT_EN.update({dd["title"]: DIRECTIONS_EN[dd["slug"]]["title"] for dd in DIRECTIONS})
for _g, _ppl in PEOPLE.items():
    for _p, _pe in zip(_ppl, PEOPLE_EN[_g][1]): ALT_EN[_p["name"]] = _pe[0]

NAV = [("dialnist.html", "Діяльність", "Our work"), ("pro-nas.html", "Про нас", "About us"), ("novyny.html", "Новини", "News")]
DONATE = L("Підтримати", "Donate")
HOME = L("Головна", "Home")

def langbtn(cls="lang"):
    return f'<button class="{cls}" type="button" data-lang-toggle aria-label="Switch language / Змінити мову"><span class="lu">EN</span><span class="le">UA</span></button>'

def header(R, cur, on_hero=False):
    items = []
    for href, uk, en in NAV:
        ac = ' aria-current="page"' if cur == href else ""
        if href == "dialnist.html":
            arr = f'<svg class="dd-arr" viewBox="0 0 104 75" aria-hidden="true"><path fill="currentColor" d="{MARK_UP}"/></svg>'
            sub = "".join(f'<a href="{u_dir(dd, R)}"><span>{LE(dd["title"], den(dd)["title"])}</span>{arr}</a>' for dd in DIRECTIONS)
            items.append(f'<div class="dd"><button type="button" aria-haspopup="true">{L(uk, en)}{ic("chev")}</button>'
                         f'<div class="dd-menu">{sub}<a class="all" href="{R}dialnist.html">{L("Усі напрями діяльності", "All areas of work")}</a></div></div>')
        else:
            items.append(f'<a href="{R}{href}"{ac}>{L(uk, en)}</a>')
    def row(href, uk, en):
        ac = ' aria-current="page"' if cur == href else ""
        return f'<a class="mm-row mm-anim" href="{R}{href}"{ac}><span>{L(uk, en)}</span>{ic("arrow")}</a>'
    dirs_m = "".join(f'<a class="mm-dir" href="{u_dir(dd, R)}"><span class="mm-ic">{dir_icon(dd["slug"])}</span><span>{LE(dd["title"], den(dd)["title"])}</span></a>' for dd in DIRECTIONS)
    mobile = f'''<div class="mm" id="mm" role="dialog" aria-modal="true" aria-label="Menu">
<div class="mm-top"><a class="logo" href="{R}index.html" aria-label="Альянс Ветеранів / Veterans Alliance">{LOGO}</a>
<div class="mm-tools"><div class="mm-lang" role="group" aria-label="Language / Мова"><button type="button" data-lang-set="uk">UA</button><button type="button" data-lang-set="en">EN</button></div>
<button class="mm-close" type="button" aria-label="Close">{ic("x")}</button></div></div>
<nav class="mm-nav" aria-label="Menu">
<div class="mm-group mm-anim"><button class="mm-row mm-acc" type="button" aria-expanded="false" aria-controls="mm-dirs"><span>{L("Діяльність", "Our work")}</span><i class="mm-plus" aria-hidden="true"></i></button>
<div class="mm-sub" id="mm-dirs"><div><div class="mm-sub-in">{dirs_m}<a class="mm-all" href="{R}dialnist.html">{L("Усі напрями діяльності", "All areas of work")}{ic("arrow")}</a></div></div></div></div>
{row("pro-nas.html", "Про нас", "About us")}{row("novyny.html", "Новини", "News")}{row("kontakty.html", "Контакти", "Contacts")}
</nav>
<div class="mm-small mm-anim"><a href="{R}pidtrymaty.html">{L("Реквізити", "Bank details")}</a><a href="{R}zvitnist.html">{L("Звітність", "Reports")}</a></div>
<div class="mm-foot mm-anim"><a class="btn btn-white" href="{R}pidtrymaty.html">{ic("heart")}{DONATE}</a>
<div class="mm-quick"><a href="mailto:{CONTACTS["general"]}"><span class="mm-qi">{ic("mail")}</span>{CONTACTS["general"]}</a><a href="tel:{CONTACTS["tel"]}"><span class="mm-qi">{ic("phone")}</span>{CONTACTS["phone"]}</a></div>
{socials()}</div></div>'''
    return f'''<a class="sr" href="#main">{L("Перейти до змісту", "Skip to content")}</a>
<header class="hdr{' on-hero' if on_hero else ''}"><div class="wrap">
<a class="logo" href="{R}index.html" aria-label="Альянс Ветеранів / Veterans Alliance">{LOGO}</a>
<nav class="nav" aria-label="Menu">{"".join(items)}</nav>
<div class="hdr-cta">{langbtn()}
<a class="btn btn-blue" href="{R}pidtrymaty.html">{DONATE}</a>
<button class="burger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mm"><i><span></span><span></span></i></button></div>
</div></header>
{mobile}'''

def footer(R):
    dirs = "".join(f'<li><a href="{u_dir(dd, R)}">{LE(dd["title"], den(dd)["title"])}</a></li>' for dd in DIRECTIONS)
    big = f'<svg class="ftr-mark" viewBox="-1 -1 106 167" aria-hidden="true"><path d="{MARK_UP}"/><path d="{MARK_LO}"/></svg>'
    return f'''<footer class="ftr"><canvas data-birds="foot" aria-hidden="true"></canvas>{big}<div class="wrap">
<div class="ftr-top">
<p class="ftr-slogan">{L("Обʼєднані<br><span>заради життя</span>", "United<br><span>for life</span>")}</p>
<div class="ftr-act"><a class="btn btn-white" href="{R}pidtrymaty.html">{ic("heart")}{DONATE}</a>
<a class="btn btn-ghost" href="mailto:{CONTACTS["general"]}">{L("Написати нам", "Write to us")}</a></div>
</div>
<div class="ftr-grid">
<div class="ftr-brand"><a class="logo" href="{R}index.html">{LOGO}</a><p>{L("Громадська організація і благодійний фонд, які очолюють ветерани.", "An NGO and a charitable foundation led by veterans.")}</p></div>
<div><h4>{L("Діяльність", "Our work")}</h4><ul>{dirs}</ul></div>
<div><h4>{L("Організація", "Organization")}</h4><ul><li><a href="{R}pro-nas.html">{L("Про нас", "About us")}</a></li><li><a href="{R}novyny.html">{L("Новини", "News")}</a></li>
<li><a href="{R}pidtrymaty.html">{L("Реквізити", "Bank details")}</a></li><li><a href="{R}zvitnist.html">{L("Звітність", "Reports")}</a></li><li><a href="{R}kontakty.html">{L("Контакти", "Contacts")}</a></li></ul></div>
<div class="ftr-contact"><h4>{L("Звʼязок", "Get in touch")}</h4><ul><li><a href="mailto:{CONTACTS["general"]}">{CONTACTS["general"]}</a></li>
<li><a href="tel:{CONTACTS["tel"]}">{CONTACTS["phone"]}</a></li><li>{L(CONTACTS["address"], ADDRESS_EN)}</li>
</ul>{socials()}</div>
</div>
<div class="ftr-bot"><span>© {E(YEARS)} {L("ГО «Альянс Ветеранів»", "NGO Veterans Alliance")}</span>
<span class="made">{L("Сайт розроблено за підтримки", "Website developed with the support of")} <a class="isy" href="https://isychenko.com/" rel="noopener" aria-label="Isychenko">{ISY}</a></span></div>
</div></footer>'''

ASSET_V = "0"          # версія css/js, щоб браузер не брав старі файли з кешу
LANG = "uk"            # дерево, яке зараз збирається: "uk" (корінь) або "en" (/en/)
CUR = {"path": "index.html"}
META = {}              # шлях -> SEO-дані, заповнює seo_meta()

def page(R, t_uk, t_en, desc, body, cur="", on_hero=False):
    m = META[CUR["path"]]
    return f'''<!DOCTYPE html>
<html lang="{LANG}"{' data-lang="en"' if LANG == "en" else ""} class="no-js"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src https://www.youtube-nocookie.com; connect-src 'self'; media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; upgrade-insecure-requests"><meta name="referrer" content="strict-origin-when-cross-origin">
{seo.head(m, CUR["path"], LANG, R, SEO_C)}
<link rel="preload" href="{R}fonts/Onest-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{R}assets/style.css?v={ASSET_V}">
</head><body>
{header(R, cur, on_hero)}
<main id="main">{body}</main>
{footer(R)}
<script src="{R}assets/site.js?v={ASSET_V}" defer></script>
</body></html>'''

def kicker(uk, en): return f'<span class="kicker">{L(E(uk), E(en))}</span>'

def lead_of(n, en=False):
    src = nen(n) if en else n
    if src.get("lead"): return src["lead"]
    return next(b for b in src["body"] if isinstance(b, str))

def news_card(n, R, feat=False, d=0):
    cats = " ".join(n["cats"])
    return (f'<a class="card rv{" feat" if feat else ""}" data-d="{d}" data-cats="{cats}" href="{u_news(n, R)}">'
            f'<div class="card-ph">{media(n["img"], R, n["title"], mode="auto")}<span class="tag">{LE(CATS[n["cats"][0]], CATS_EN[n["cats"][0]])}</span></div>'
            f'<div class="card-b"><h3>{LE(n["title"], nen(n)["title"])}</h3><p>{LE(lead_of(n), lead_of(n, True))}</p>'
            f'<div class="card-f"><time datetime="{n["date"]}">{ic("cal")}{DT(n["date"])}</time><span class="more">{L("Читати", "Read")}{ic("arrow")}</span></div></div></a>')

def vet_card(p, pe, R, d=0):
    return f'''<article class="vet rv" data-d="{d}"><div class="vet-ph">{media(p["img"], R, p["name"])}</div>
<div class="vet-b"><div class="role">{LE(p["role"], pe[1])}</div><h3>{LE(p["name"], pe[0])}</h3>
<ul>{"".join(f"<li>{LE(a, b)}</li>" for a, b in zip(p["about"], pe[2]))}</ul></div></article>'''

def cta(R):
    return f'''<section class="band-tight"><div class="wrap"><div class="cta rv"><canvas data-birds="cta" aria-hidden="true"></canvas>
<h2 class="t-h2">{L("Підтримайте ветеранів, які повертаються до життя", "Support veterans on their way back to life")}</h2>
<p>{L("Ваша підтримка допомагає розвивати програми реабілітації, адаптивного спорту та допомоги дітям, які постраждали від війни. Реквізити для гривневих і валютних переказів, а також онлайн-оплата карткою.",
     "Your support helps us grow rehabilitation, adaptive sports and programmes for children affected by the war. Bank details for UAH and foreign currency transfers, plus online card payment.")}</p>
<div class="hero-act"><a class="btn btn-white" href="{R}pidtrymaty.html">{ic("heart")}{DONATE}</a>
<a class="btn btn-ghost" href="{R}kontakty.html#partnership">{L("Стати партнером", "Become a partner")}</a></div></div></div></section>'''

def crumbs(R, *parts):
    out = [f'<a href="{R}index.html">{HOME}</a>']
    for p in parts:
        out.append("<span>/</span>" + p)
    return f'<nav class="crumbs">{"".join(out)}</nav>'

def paras(lst): return "".join(f"<p>{E(clean(p))}</p>" for p in lst)

# ================= PAGES =================
def p_home():
    R = ""
    leaders = HOME_VETS
    lh = "".join(vet_card(p, pe, R, i*100) for i, (p, pe) in enumerate(leaders))
    def fsrc(f):
        kind, slug = f["src"].split("/")
        return f'{R}{"novyny" if kind == "news" else "napryamky"}/{slug}.html'
    facts = "".join(f'''<div class="fact"><b><span data-n="{f["n"]}">{f["n"]}</span>{L(f["suf"], FACTS_SUF_EN[i])}</b><p>{LE(f["t"], FACTS_EN[i])}</p>
{f'<a href="{fsrc(f)}">' + L("Джерело", "Source") + "</a>" if "/" in f.get("src", "") else ""}</div>''' for i, f in enumerate(FACTS))
    dirs = "".join(f'''<a class="dir rv" data-i="{i}" data-d="{i*60}" href="{u_dir(dd, R)}">{media(dd["cover"], R, dd["title"], mode="natural")}
<div class="dir-txt"><h3><span>{LE(dd["title"], den(dd)["title"])}</span>{ic("arrow")}</h3><p>{LE(dd["short"], den(dd)["short"])}</p></div></a>''' for i, dd in enumerate(DIRECTIONS))
    stage = "".join(media(dd["cover"], R, "") for dd in DIRECTIONS)
    gal = "".join(f'''<a class="g-item" href="{R + g["href"] if g.get("href") and not g["href"].startswith(("http", "mailto")) else (g.get("href") or "#")}" draggable="false" style="--r:{ratio(g["img"]):.4f}">{media(g["img"], R, g["title"]["uk"])}
<div class="g-cap"><time>{DT(g["date"])}</time><b>{LE(g["title"]["uk"], g["title"].get("en") or g["title"]["uk"])}</b></div><span class="g-go">{ic("arrow")}</span></a>''' for g in GALLERY)
    f0 = NEWS[0]
    rows = "".join(f'''<a class="nrow rv" data-d="{i*80}" href="{u_news(n, R)}"><div class="nrow-ph">{media(n["img"], R, n["title"], mode="auto")}</div>
<div class="nrow-b"><span class="ncat">{LE(CATS[n["cats"][0]], CATS_EN[n["cats"][0]])}</span><h3>{LE(n["title"], nen(n)["title"])}</h3><time datetime="{n["date"]}">{ic("cal")}{DT(n["date"])}</time></div></a>''' for i, n in enumerate(NEWS[1:4]))
    cards = f'''<div class="nhome"><a class="nf rv" href="{u_news(f0, R)}">{media(f0["img"], R, f0["title"])}
<div class="nf-b"><span class="tag">{LE(CATS[f0["cats"][0]], CATS_EN[f0["cats"][0]])}</span><h3>{LE(f0["title"], nen(f0)["title"])}</h3><p>{LE(lead_of(f0), lead_of(f0, True))}</p>
<div class="nf-f"><time datetime="{f0["date"]}">{ic("cal")}{DT(f0["date"])}</time><span class="more">{L("Читати", "Read")}{ic("arrow")}</span></div></div></a>
<div class="nlist">{rows}</div></div>'''
    partners = "".join(f'''<a class="partner" href="{p["url"] or "#"}" rel="noopener"><div class="logo-img"><img src="{img_src(p["img"], R)}" data-orig="{orig(p["img"])}" alt="{E(p["name"]["uk"] if LANG == "uk" else (p["name"].get("en") or p["name"]["uk"]))}" loading="lazy"></div><span>{LE(p["name"]["uk"], p["name"].get("en") or p["name"]["uk"])}</span></a>''' for p in PARTNERS)
    body = f'''
<section class="hero" aria-label="{SLOGAN}">
<div class="hero-glow" aria-hidden="true"><i></i><i></i></div>
<canvas class="clouds" data-clouds aria-hidden="true"></canvas>
<canvas class="back" data-birds="back" aria-hidden="true"></canvas>
<div class="mark-big" aria-hidden="true"><svg viewBox="-2 -2 108 169"><g class="gu"><path class="up" pathLength="1" d="{MARK_UP}"/><path class="shine" pathLength="1" d="{MARK_UP}"/></g><g class="gl"><path class="lo" pathLength="1" d="{MARK_LO}"/><path class="shine s2" pathLength="1" d="{MARK_LO}"/></g></svg></div>
<div class="wrap hero-in">
<div class="hero-txt">
<span class="kicker fade-up">{L("Громадська організація ветеранів", "A veteran-led organization")}</span>
<h1 class="t-display"><span class="lu"><span><i>Обʼєднані</i></span><span class="l2"><i>заради</i></span> <span class="l3"><i>життя</i></span></span><span class="le" lang="en"><span><i>United</i></span><span><i>for life</i></span></span></h1>
<p class="t-lead fade-up">{L("Ветерани, які пройшли війну, допомагають пораненим побратимам і цивільним повернутися до повноцінного життя. Реабілітація, адаптивний спорт, міжнародне право і допомога дітям.",
  "Veterans who have been through the war help wounded comrades and civilians return to a full life. Rehabilitation, adaptive sports, international law and help for children.")}</p>
<div class="hero-act fade-up"><a class="btn btn-white" href="pidtrymaty.html">{ic("heart")}{DONATE}</a><a class="btn btn-ghost" href="dialnist.html">{L("Наша діяльність", "Our work")}</a></div>
</div></div>
</section>

<section class="band" id="intro"><div class="wrap">
<div class="intro2">
<div class="rv">{kicker("Обʼєднання «Альянс Ветеранів»", "Veterans Alliance")}<p class="statement">{LE(ABOUT_LEAD, ABOUT_LEAD_EN)}</p></div>
<div class="intro-side rv" data-d="120"><p class="t-lead">{LE(MISSION, MISSION_EN)}</p>
<a class="link" href="pro-nas.html">{L("Про організацію і команду", "About the organization and team")}{ic("arrow")}</a></div>
</div>
<div class="vets two">{lh}</div>
</div></section>

<section class="gallery-band"><div class="wrap">
<div class="sec-head rv"><div>{kicker("Моменти", "Moments")}<h2 class="t-h2" style="margin-top:16px">{L("Як це виглядає насправді", "What it looks like on the ground")}</h2></div>
<div class="g-ctrl"><button class="g-btn" data-g="-1" aria-label="Previous">{ic("back")}</button><button class="g-btn" data-g="1" aria-label="Next">{ic("arrow")}</button></div></div></div>
<div class="gallery" tabindex="0" aria-label="Gallery">{gal}</div></section>

<section class="band-tight white"><div class="wrap">
<div class="sec-head rv"><h2 class="t-h2">{L("Що вже зроблено", "What has been done")}</h2></div>
<div class="facts rv">{facts}</div></div></section>

<section class="band"><div class="wrap">
<div class="sec-head rv"><div>{kicker("Діяльність", "Our work")}<h2 class="t-h2" style="margin-top:16px">{L("Чотири напрями роботи", "Four areas of work")}</h2></div>
<p class="t-lead" style="font-size:17px">{LE(DIRECTIONS_INTRO[0], DIRECTIONS_INTRO_EN[0])}</p></div>
<div class="dirs-wrap"><div class="dirs">{dirs}</div><div class="dir-stage" aria-hidden="true">{stage}</div></div>
</div></section>

<section class="band inkband"><div class="wrap video">
<div class="rv"><h2 class="t-h2">{L("Ветерани для людей", "Veterans for people")}</h2>
<p class="t-lead" style="margin-top:20px">{L("Головний принцип нашої організації. Подивіться відео про те, як працює «Альянс Ветеранів».", "The main principle of our organization. Watch a video about how Veterans Alliance works.")}</p></div>
<a class="vthumb rv" data-d="80" data-yt="{VIDEO_ID}" href="{CONTACTS["youtube"] or "#"}" rel="noopener">{media(VIDEO.get("img") or "video", R, "Ветерани-учасники програми адаптивного гірськолижного спорту на схилі", mode="natural")}
<span class="play"><i>{ic("play")}</i>{L("Дивитися відео", "Watch the video")}</span></a>
</div></section>

<section class="band"><div class="wrap">
<div class="sec-head rv"><h2 class="t-h2">{L("Новини", "News")}</h2><a class="link" href="novyny.html">{L("Усі новини", "All news")}{ic("arrow")}</a></div>
{cards}</div></section>

<section class="band-tight"><div class="wrap">
<div class="sec-head rv"><h2 class="t-h2">{L("Партнери", "Partners")}</h2><p class="t-small">{L("Організації, громади і компанії, з якими ми реалізуємо програми.", "Organizations, communities and companies we run our programmes with.")}</p></div>
<div class="partners rv">{partners}</div></div></section>
{cta(R)}'''
    return page(R, "Альянс Ветеранів, обʼєднані заради життя", "Veterans Alliance, united for life", ABOUT_LEAD, body, "", on_hero=True)

def p_directions():
    R = ""
    secs = "".join(f'''<article class="block rv">{media(dd["cover"], R, dd["title"], mode="natural")}
<div><h2 class="t-h2">{LE(dd["title"], den(dd)["title"])}</h2>{LB(paras(dd["intro"]), paras(den(dd)["intro"]), cls="txt")}
<p style="margin-top:28px"><a class="btn btn-line" href="{u_dir(dd, R)}">{L("Детальніше", "Learn more")}{ic("arrow")}</a></p></div></article>''' for dd in DIRECTIONS)
    body = f'''<section class="phero"><div class="wrap split wide">
<div>{crumbs(R, L("Діяльність", "Our work"))}
<h1 class="t-h1">{L("Напрями діяльності", "Areas of work")}</h1>
<p class="t-lead">{LE(DIRECTIONS_INTRO[0], DIRECTIONS_INTRO_EN[0])}</p><p class="t-lead" style="margin-top:16px">{LE(DIRECTIONS_INTRO[1], DIRECTIONS_INTRO_EN[1])}</p></div>
</div><div class="wrap">{media("d-hero", R, "Альянс Ветеранів", eager=True, mode="natural", cls="banner", sizes="(max-width: 1340px) 100vw, 1280px")}</div></section>
<section class="band"><div class="wrap blocks">{secs}</div></section>{cta(R)}'''
    return page(R, "Діяльність, Альянс Ветеранів", "Our work, Veterans Alliance", DIRECTIONS_INTRO[0], body, "dialnist.html")

def p_direction(dd):
    R = "../"; de = den(dd)
    blocks = "".join(f'''<article class="block rv">{media(b["img"], R, b["title"], mode="natural")}<div><h2 class="t-h2">{LE(b["title"], be["title"])}</h2>
{LB(paras(b["p"]), paras(be["p"]), cls="txt")}
<p style="margin-top:28px"><a class="btn btn-blue" href="{R}pidtrymaty.html">{ic("heart")}{DONATE}</a></p></div></article>''' for b, be in zip(dd["blocks"], de["blocks"]))
    rel = [n for n in NEWS if dd["cat"] in n["cats"]][:3]
    reln = (f'''<section class="band white"><div class="wrap"><div class="sec-head rv"><h2 class="t-h2">{L("Новини напряму", "News from this area")}</h2>
<a class="link" href="{R}novyny.html#{dd["cat"]}">{L("Усі новини напряму", "All news from this area")}{ic("arrow")}</a></div><div class="cards">{"".join(news_card(n, R, d=i*80) for i, n in enumerate(rel))}</div></div></section>''') if rel else ""
    others = "".join(f'<a href="{u_dir(o, R)}">{media(o["cover"], R)}<span>{LE(o["title"], den(o)["title"])}</span>{ic("arrow")}</a>' for o in DIRECTIONS if o is not dd)
    intro = LB("".join(f'<p class="t-lead">{E(clean(p))}</p>' for p in dd["intro"]), "".join(f'<p class="t-lead">{E(p)}</p>' for p in de["intro"]))
    body = f'''<section class="phero"><div class="wrap split wide">
<div>{crumbs(R, f'<a href="{R}dialnist.html">{L("Діяльність", "Our work")}</a>')}
<h1 class="t-h1">{LE(dd["title"], de["title"])}</h1>{intro}
<div class="hero-act"><a class="btn btn-blue" href="{R}pidtrymaty.html">{ic("heart")}{L("Підтримати напрям", "Support this work")}</a></div></div>
</div><div class="wrap">{media(dd["hero"], R, dd["title"], eager=True, mode="natural", cls="banner", sizes="(max-width: 1340px) 100vw, 1280px")}</div></section>
{f'<section class="band"><div class="wrap blocks">{blocks}</div></section>' if blocks else ''}
{reln}
<section class="band-tight"><div class="wrap"><h2 class="t-h3" style="margin-bottom:20px">{L("Інші напрями", "Other areas")}</h2><div class="dir-nav">{others}</div></div></section>
{cta(R)}'''
    return page(R, f'{dd["title"]}, Альянс Ветеранів', f'{de["title"]}, Veterans Alliance', dd["intro"][0], body, "dialnist.html")

def p_about():
    R = ""
    groups = ""
    for gi, (g, ppl) in enumerate(PEOPLE.items()):
        g_en, ppl_en = PEOPLE_EN[g]
        if PEOPLE_STYLE.get(g) == "vets":
            cards = "".join(vet_card(p, pe, R, i*100) for i, (p, pe) in enumerate(zip(ppl, ppl_en)))
            groups += f'<div class="group"><div class="g-rule rv"><h2>{LE(g, g_en)}</h2><span class="line" aria-hidden="true"></span></div><div class="vets three">{cards}</div></div>'
            continue
        cards = ""
        for i, (p, pe) in enumerate(zip(ppl, ppl_en)):
            cards += f'''<div class="person rv" data-d="{(i%3)*70}"><div class="pp">{media(p["img"], R, p["name"])}</div><div class="pb"><h3>{LE(p["name"], pe[0])}</h3><div class="role">{LE(p["role"], pe[1])}</div></div></div>'''
        groups += f'<div class="group gsplit"><div class="g-rule rv"><h2>{LE(g, g_en)}</h2><span class="line" aria-hidden="true"></span></div><div class="people">{cards}</div></div>'
    big = f'<svg class="mm-mark" viewBox="0 0 104 165" aria-hidden="true"><path d="{MARK_UP}"/><path d="{MARK_LO}"/></svg>'
    body = f'''<section class="phero about-hero"><div class="wrap">
{crumbs(R, L("Про нас", "About us"))}
<div class="ah-grid"><h1 class="t-display">{L("Обʼєднані<br>заради життя", "United<br>for life")}</h1>
<p class="t-lead">{LE(ABOUT_LEAD, ABOUT_LEAD_EN)}</p></div>
{media("slide-hub", R, "Альянс Ветеранів", eager=True, mode="natural", cls="banner", sizes="(max-width: 1340px) 100vw, 1280px")}</div></section>
<section class="band-tight"><div class="wrap mi">
<div class="mi-card blue rv"><span class="mi-k">{L("Місія", "Mission")}</span><p>{LE(MISSION, MISSION_EN)}</p></div>
<div class="mi-card rv" data-d="100"><span class="mi-k">{L("Наш вплив", "Our impact")}</span><p>{LE(IMPACT, IMPACT_EN)}</p>
<a class="link" href="dialnist.html">{L("Напрями діяльності", "Areas of work")}{ic("arrow")}</a></div></div></section>
<section class="band"><div class="wrap">{groups}</div></section>{cta(R)}'''
    return page(R, "Про нас, Альянс Ветеранів", "About us, Veterans Alliance", MISSION, body, "pro-nas.html")

def p_news():
    R = ""
    used = {c for n in NEWS for c in n["cats"]}
    cnt = {c: sum(c in n["cats"] for n in NEWS) for c in used}
    chips = f'<button class="chip" data-f="all" aria-pressed="true">{L("Усі", "All")}<small>{len(NEWS)}</small></button>' + "".join(
        f'<button class="chip" data-f="{c}" aria-pressed="false">{LE(CATS[c], CATS_EN[c])}<small>{cnt[c]}</small></button>' for c in CATS if c in used)
    cards = "".join(news_card(n, R, feat=(i == 0), d=min(i, 3)*60) for i, n in enumerate(NEWS))
    body = f'''<section class="phero" style="padding-bottom:32px"><div class="wrap">
{crumbs(R, L("Новини", "News"))}<h1 class="t-h1">{L("Новини", "News")}</h1>
<p class="t-lead">{L("Програми, партнерства і люди «Альянсу Ветеранів». Від нових до старих.", "Programmes, partnerships and people of Veterans Alliance. Newest first.")}</p></div></section>
<section style="padding-bottom:clamp(64px,8vw,112px)"><div class="wrap"><div class="chips" role="group" aria-label="Filter">{chips}</div>
<div class="cards">{cards}</div></div></section>{cta(R)}'''
    return page(R, "Новини, Альянс Ветеранів", "News, Veterans Alliance", "Новини громадської організації «Альянс Ветеранів»", body, "novyny.html")

def inl(t, en=False):
    """Текст абзацу: **жирний**, *курсив*; усе інше екранується."""
    t = E(t if en else clean(t))
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", t)
    return t
def prose(body, en=False):
    out = []
    for b in body:
        if isinstance(b, str): out.append(f"<p>{inl(b, en)}</p>")
        elif "items" in b:
            tag = "ol" if b.get("ordered") else "ul"
            out.append((f'<h3>{inl(b["list"], en)}</h3>' if b.get("list") else "") + f'<{tag}>{"".join(f"<li>{inl(x, en)}</li>" for x in b["items"])}</{tag}>')
        elif "quote" in b: out.append(f'<blockquote><p>{inl(b["quote"], en)}</p>' + (f'<cite>{inl(b["who"], en)}</cite>' if b.get("who") else "") + '</blockquote>')
    return "".join(out)

def words(body):
    return sum(len((b if isinstance(b, str) else " ".join(b.get("items", [])) + b.get("quote", "")).split()) for b in body)

def p_article(i, n):
    R = "../"; ne = nen(n)
    rel = [x for x in NEWS if x is not n and set(x["cats"]) & set(n["cats"])][:3]
    if len(rel) < 3: rel += [x for x in NEWS if x is not n and x not in rel][:3 - len(rel)]
    prev_ = NEWS[i+1] if i + 1 < len(NEWS) else None
    next_ = NEWS[i-1] if i > 0 else None
    pn = (f'<a href="{u_news(prev_, R)}">{media(prev_["img"], R, mode="auto")}<div><small>{ic("back")}{L("Попередня", "Previous")}</small><b>{LE(prev_["title"], nen(prev_)["title"])}</b></div></a>' if prev_ else "<span></span>") + \
         (f'<a class="nx" href="{u_news(next_, R)}"><div><small>{L("Наступна", "Next")}{ic("arrow")}</small><b>{LE(next_["title"], nen(next_)["title"])}</b></div>{media(next_["img"], R, mode="auto")}</a>' if next_ else "")
    pills = "".join(f'<a class="cat-pill" href="{R}novyny.html#{c}">{LE(CATS[c], CATS_EN[c])}</a>' for c in n["cats"])
    mins_uk = max(1, round(words(n["body"]) / 180)); mins_en = max(1, round(words(ne["body"]) / 200))
    portrait = ratio(n["img"]) < 1.2
    head = f'''{crumbs(R, f'<a href="{R}novyny.html">{L("Новини", "News")}</a>')}
<div class="pills">{pills}</div>
<h1 class="t-h1">{LE(n["title"], ne["title"])}</h1>'''
    meta = f'''<div class="art-meta">
<span class="mi">{ic("cal")}<time datetime="{n["date"]}">{DT(n["date"])}</time></span>
<span class="mi">{ic("clock")}{L(f"{mins_uk} хв читання", f"{mins_en} min read")}</span>
<button class="copy" data-copy="__url__">{ic("link")}{L("Копіювати посилання", "Copy link")}</button></div>'''
    if portrait:
        hero = f'''<div class="art-split"><div class="art-hd">{head}{meta}</div>
{media(n["img"], R, n["title"], cls="art-portrait", eager=True, mode="natural")}</div>'''
    else:
        hero = f'''<div class="art-head">{head}</div>{media(n["img"], R, n["title"], cls="art-cover", eager=True, mode="natural", sizes="(max-width: 1340px) 100vw, 1280px")}{meta}'''
    relc = "".join(news_card(x, R, d=k*80) for k, x in enumerate(rel))
    body = f'''<div class="read-bar" aria-hidden="true"><i></i></div>
<section class="phero art-hero" style="padding-bottom:0"><div class="wrap">{hero}
<div class="art"><div class="art-main">{LB(prose(n["body"]), prose(ne["body"], True), cls="prose")}{docs_html(n, R)}</div>
<aside class="art-side">
<div class="side-card"><h4>{L("Підтримати роботу Альянсу", "Support Veterans Alliance")}</h4><p>{L("Реабілітація, адаптивний спорт і допомога дітям тримаються на вашій підтримці.", "Rehabilitation, adaptive sports and help for children rely on your support.")}</p>
<a class="btn btn-white" href="{R}pidtrymaty.html">{ic("heart")}{DONATE}</a></div>
<a class="link" href="{R}novyny.html">{ic("back")}{L("Усі новини", "All news")}</a>
</aside></div>
<nav class="pn" aria-label="News">{pn}</nav></div></section>
<section class="band"><div class="wrap"><div class="sec-head rv"><h2 class="t-h2">{L("Читайте також", "Read also")}</h2><a class="link" href="{R}novyny.html">{L("Усі новини", "All news")}{ic("arrow")}</a></div>
<div class="cards">{relc}</div></div></section>'''
    return page(R, clean(n["title"]), ne["title"], clean(lead_of(n))[:180], body, "novyny.html")

def docs_html(n, R):
    docs = n.get("docs") or []
    if not docs: return ""
    out = []
    for d in docs:
        f = d["file"]; ext = f.rsplit(".", 1)[-1].upper()
        t = d.get("name") or {}; tu = t.get("uk") or f.rsplit("/", 1)[-1]; te = t.get("en") or tu
        target = ' target="_blank" rel="noopener"' if ext == "PDF" else " download"
        out.append(f'''<a class="doc" href="{R}{f}"{target}><span class="doc-ic">{ic("file")}</span><span class="doc-t"><b>{LE(tu, te)}</b><small>{ext}{(", " + E(d["size"])) if d.get("size") else ""}</small></span><span class="doc-go">{ic("out" if ext == "PDF" else "down")}</span></a>''')
    return f'''<div class="docs"><h2 class="t-h3">{L("Документи", "Documents")}</h2><div class="doc-list">{"".join(out)}</div></div>'''

def p_support():
    R = ""
    orgtabs = "".join(f'<button role="tab" id="t-{o["id"]}" aria-controls="o-{o["id"]}" aria-selected="{"true" if i == 0 else "false"}">{LE(o["short"], ORGS_EN[o["id"]][1])}</button>' for i, o in enumerate(ORGS))
    def row(lbl, val, lang, mono=False, copy=True):
        cp = f'<button class="copy" data-copy="{E(val)}" aria-label="{"Копіювати" if lang == "uk" else "Copy"}">{ic("copy")}<span class="copy-t">{"Копіювати" if lang == "uk" else "Copy"}</span></button>' if copy and val else ""
        return f'<div class="row"><dt>{E(lbl)}</dt><dd class="{"mono" if mono else ""}"><span>{E(val)}</span>{cp}</dd></div>'
    def paycard(c):
        t, tx, bt = c["title"], c["text"], c["btn"]
        return (f'''<div class="paybox{" blue" if c.get("color") == "blue" else ""}"><h3 class="t-h3">{LE(t["uk"], t.get("en") or t["uk"])}</h3><p>{LE(tx["uk"], tx.get("en") or tx["uk"])}</p>'''
                f'''<a class="btn btn-white" href="{c["link"] or "#"}" rel="noopener">{LE(bt["uk"] or "Перейти", bt.get("en") or "Open")}{ic("out")}</a></div>''')
    panels = ""
    for i, o in enumerate(ORGS):
        name_en = ORGS_EN[o["id"]][0]
        accs = o["accounts"]
        curtabs = "".join(f'<button role="tab" aria-controls="c-{o["id"]}-{k}" aria-selected="{"true" if k == 0 else "false"}">{E(a["cur"])}</button>' for k, a in enumerate(accs))
        curs = ""
        for k, a in enumerate(accs):
            def rows(lang, a=a):
                pick = lambda d: (d.get("uk", "") if lang == "uk" else (d.get("en") or d.get("uk", ""))) if isinstance(d, dict) else str(d)
                return "".join(row(pick(r["label"]), pick(r["value"]), lang, r.get("mono"), r.get("copy", True)) for r in a["rows"] if pick(r["label"]) or pick(r["value"]))
            curs += f'<div class="cur{" on" if k == 0 else ""}" id="c-{o["id"]}-{k}" role="tabpanel">{LB(rows("uk"), rows("en"), tag="dl", cls="rows")}</div>'
        if len(accs) < 2: curtabs = ""
        panels += f'''<div class="org{" on" if i == 0 else ""}" id="o-{o["id"]}" role="tabpanel" aria-labelledby="t-{o["id"]}">
<div class="req"><h2 class="t-h3" style="margin-bottom:16px">{L("Реквізити " + E(o["name"]), "Bank details, " + E(name_en))}</h2>{f'<div class="seg" role="tablist" aria-label="Currency">{curtabs}</div>' if curtabs else ""}{curs or f'<p class="t-small">{L("Реквізити зʼявляться найближчим часом.", "Bank details will be added soon.")}</p>'}</div>
<div class="payboxes">{"".join(paycard(c) for c in o["cards"])}</div></div>'''
    body = f'''<section class="phero"><div class="wrap">
{crumbs(R, L("Підтримати", "Donate"))}
<h1 class="t-h1">{L("Ми будемо вдячні за будь-яку підтримку", "We would appreciate any support you can give")}</h1>
<p class="t-lead">{L("Оберіть організацію, валюту і скопіюйте потрібні поля. Для переказу в гривнях карткою є онлайн-оплата.", "Choose the organization and currency, then copy the fields you need. Card payments in UAH can be made online.")}</p></div></section>
<section style="padding-bottom:clamp(64px,8vw,112px)"><div class="wrap">
{f'<div class="seg orgs" role="tablist" aria-label="Organization" style="--n:{len(ORGS)}">{orgtabs}</div>' if len(ORGS) > 1 else ""}{panels}
<p class="t-small" style="margin-top:24px">{L("Хочете підтримати конкретну програму або стати партнером? Напишіть на", "Want to support a specific programme or become a partner? Write to")} <a class="link" href="mailto:{CONTACTS["partnership"]}">{CONTACTS["partnership"]}</a></p>
</div></section>'''
    return page(R, "Підтримати, Альянс Ветеранів", "Donate, Veterans Alliance", "Реквізити для підтримки ГО «Альянс Ветеранів» та БО «МБФ «Альянс Ветеранів»", body, "pidtrymaty.html")

def p_contacts():
    R = ""
    def card(uk, en, val, href, big=False):
        return f'''<div class="ccard rv{" big" if big else ""}"><small>{L(uk, en)}</small><a href="{href}"><b>{E(val)}</b></a>
<button class="copy" data-copy="{E(val)}">{ic("copy")}{L("Копіювати", "Copy")}</button></div>'''
    body = f'''<section class="phero"><div class="wrap">
{crumbs(R, L("Контакти", "Contacts"))}
<h1 class="t-h1">{L("Ми будемо раді обговорити співпрацю", "We would be glad to discuss cooperation")}</h1>
<p class="t-lead">{L("Пишіть на адресу, яка підходить під ваш запит, і ми відповімо.", "Write to the address that fits your request and we will get back to you.")}</p></div></section>
<section style="padding-bottom:clamp(64px,8vw,112px)"><div class="wrap cgrid">
{card("Загальні запити", "General enquiries", CONTACTS["general"], "mailto:" + CONTACTS["general"], True)}
{card("Співпраця і партнерства", "Cooperation and partnerships", CONTACTS["partnership"], "mailto:" + CONTACTS["partnership"]).replace('class="ccard rv"', 'class="ccard rv" id="partnership"', 1)}
{card("Запити від медіа", "Media enquiries", CONTACTS["media"], "mailto:" + CONTACTS["media"])}
{card("Телефон", "Phone", CONTACTS["phone"], "tel:" + CONTACTS["tel"])}
<div class="ccard rv"><small>{L("Юридична адреса", "Legal address")}</small><b>{L(CONTACTS["address"], ADDRESS_EN)}</b></div>
</div></section>
<section class="band white" id="join"><div class="wrap">
<div class="sec-head rv"><div><h2 class="t-h2">{L("Як стати партнером", "How to partner with us")}</h2></div>
<p class="t-lead" style="font-size:17px">{L("Організація запрошує до співпраці бізнес, донорів, ветеранів, тренерів і спортсменів. Ось де ваша участь працює найкраще.", "The organization welcomes cooperation with businesses, donors, veterans, coaches and athletes. Here is where your involvement works best.")}</p></div>
<div class="ways">
<div class="way rv"><span class="dd-ic">{dir_icon("biz")}</span><h3>{L("Бізнес", "Business")}</h3><p>{L("Працевлаштування ветеранів і політики підтримки ветеранів у компанії. Ми допомагаємо їх розробити та впровадити.", "Hiring veterans and veteran support policies in your company. We help design and implement them.")}</p><a class="link" href="{R}napryamky/stiykist-ta-vidnovlennya.html">{L("Напрям «Стійкість та відновлення»", "Resilience and recovery")}{ic("arrow")}</a></div>
<div class="way rv" data-d="80"><span class="dd-ic">{dir_icon("humanitarna-dopomoha")}</span><h3>{L("Донори і фонди", "Donors and foundations")}</h3><p>{L("Підтримка програм реабілітації, адаптивного спорту, повернення депортованих дітей та Recovery Camp.", "Support for rehabilitation, adaptive sports, the return of deported children and the Recovery Camp.")}</p><a class="link" href="{R}pidtrymaty.html">{L("Реквізити", "Bank details")}{ic("arrow")}</a></div>
<div class="way rv" data-d="160"><span class="dd-ic">{dir_icon("stiykist-ta-vidnovlennya")}</span><h3>{L("Тренери, спортсмени, ветерани", "Coaches, athletes, veterans")}</h3><p>{L("Розвиток адаптивного гірськолижного спорту і хабу в Бориславі, наставництво за принципом «рівний–рівному».", "Developing adaptive skiing and the hub in Boryslav, peer-to-peer mentorship.")}</p><a class="link" href="{R}novyny.html#resilience">{L("Новини програм", "Programme news")}{ic("arrow")}</a></div>
</div>
<p style="margin-top:32px"><a class="btn btn-blue" href="mailto:{CONTACTS["partnership"]}">{L("Написати про партнерство", "Write about a partnership")}{ic("arrow")}</a></p>
</div></section>'''
    return page(R, "Контакти, Альянс Ветеранів", "Contacts, Veterans Alliance", "Контакти ГО «Альянс Ветеранів»", body, "kontakty.html")

def reports_html(R):
    if not REPORTS:
        return f'''<div class="empty rv"><h2 class="t-h3">{L("Звіти зʼявляться тут", "Reports will appear here")}</h2>
<p>{L("Як тільки команда опублікує звіт, він зʼявиться тут окремою карткою з роком і файлом.", "As soon as the team publishes a report, it will appear here as a card with the year and the file.")}</p>
<a class="btn btn-line" href="{R}pidtrymaty.html">{L("Реквізити організацій", "Bank details")}{ic("arrow")}</a></div>'''
    out = []
    for i, r in enumerate(REPORTS):
        f = r.get("file", "")
        ext = f.rsplit(".", 1)[-1].upper() if "." in f else ""
        href = (R + f) if f and not f.startswith("http") else (f or "#")
        size = r.get("size", "")
        t, d = r["title"], r.get("desc", {"uk": "", "en": ""})
        open_btn = f'<a class="btn btn-blue" href="{href}" target="_blank" rel="noopener">{L("Відкрити", "Open")}{ic("out")}</a>' if ext == "PDF" else ""
        out.append(f'''<article class="rep rv" data-d="{(i % 3) * 80}"><div class="rep-top"><span class="rep-year">{E(str(r.get("year", "")))}</span><span class="rep-ext">{ext}{(" " + E(size)) if size else ""}</span></div>
<span class="rep-ic">{ic("file")}</span><h3>{LE(t["uk"], t.get("en") or t["uk"])}</h3>{f"<p>{LE(d['uk'], d.get('en') or d['uk'])}</p>" if d.get("uk") else ""}
<div class="rep-act">{open_btn}<a class="btn btn-line" href="{href}" download>{L("Завантажити", "Download")}</a></div></article>''')
    return '<div class="reps">' + "".join(out) + "</div>"

def p_reports():
    R = ""
    body = f'''<section class="phero"><div class="wrap">
{crumbs(R, L("Звітність", "Reports"))}
<h1 class="t-h1">{L("Звітність", "Reports")}</h1>
<p class="t-lead">{L("Річні та фінансові звіти ГО «Альянс Ветеранів» і БО «МБФ «Альянс Ветеранів».", "Annual and financial reports of NGO Veterans Alliance and the charitable foundation Veterans Alliance.")}</p></div></section>
<section style="padding-bottom:clamp(64px,8vw,112px)"><div class="wrap">
{reports_html(R)}</div></section>'''
    return page(R, "Звітність, Альянс Ветеранів", "Reports, Veterans Alliance", "Звітність ГО «Альянс Ветеранів»", body, "zvitnist.html")

# ================= SEO =================
SEO_C = {
    "general": CONTACTS["general"], "media": CONTACTS["media"], "partnership": CONTACTS["partnership"], "tel": CONTACTS["tel"],
    "street_uk": "вул. Басейна, 5Б", "city_uk": "Київ", "street_en": "5B Baseina St", "city_en": "Kyiv", "zip": "01024",
    "mission": {"uk": MISSION, "en": MISSION_EN},
    "same_as": [x["url"] for x in SOCIALS],
    "verify": S.get("seo", {}) if isinstance(S.get("seo"), dict) else {},
}

def UE(uk, en): return {"uk": uk, "en": en}

SHORT = {  # короткі заголовки для пошуку: повний заголовок новини лишається на сторінці
 "n-savka": ("Анастасію Савку нагороджено орденом «За мужність»", "Anastasiia Savka awarded the Order of Courage"),
 "n-vershyny": ("Проєкт «Вершини мужності» завершено", "The Peaks of Courage project is completed"),
 "n-reintegration": ("Альянс Ветеранів розбудовує систему реінтеграції ветеранів", "Building a veterans reintegration system"),
 "n-season": ("Перший сезон адаптивного гірськолижного спорту для ветеранів", "First adaptive skiing season for veterans completed"),
 "n-hub": ("Перший в Україні хаб адаптивного гірськолижного спорту", "Ukraine’s first Adaptive Skiing Hub for veterans"),
 "n-usa-vets": ("Українські та американські ветерани разом для реабілітації", "US and Ukrainian veterans team up for rehabilitation"),
 "n-usa-start": ("У США стартував проєкт реабілітації ветеранів з ампутацією", "US rehab project for veterans with lower-limb amputations"),
 "n-usa-arrive": ("Команда Adaptive Skiing for Veterans прибула до США", "Adaptive Skiing for Veterans team arrives in the US"),
 "n-selection": ("Відбір ветеранів та ветеранок на навчання у США", "Selection of veterans for training in the US begins"),
 "n-memorandum": ("Хаб адаптивного гірськолижного спорту в Бориславі", "Adaptive Skiing Hub for veterans in Boryslav"),
 "n-paintball": ("«Срібло» на Всеукраїнських змаганнях з адаптивного пейнтболу", "Silver at the All-Ukrainian Adaptive Paintball Championship"),
 "n-ski": ("Адаптивний гірськолижний спорт в Україні", "Developing adaptive skiing in Ukraine"),
 "n-nato": ("Ветерани звернулися до генсека НАТО Марка Рютте", "Ukrainian veterans appeal to NATO’s Mark Rutte"),
 "n-medicine": ("Тактична медицина для дітей і підлітків від ветеранів", "Tactical medicine skills for Ukrainian children and teens"),
 "n-conference": ("Президент Альянсу Ветеранів на конференції «Повернення»", "Veterans Alliance President at the “Return” conference"),
 "n-pohorilyi": ("Артема Погорілого нагороджено орденом «За заслуги» ІІІ ступеня", "Artem Pohorilyi awarded the Order of Merit, Third Class"),
}

def desc_src(n, en=False):
    """Лід, а якщо він короткий, то лід і наступні абзаци без повторів."""
    src = nen(n) if en else n
    out = lead_of(n, en).strip()
    W = lambda t: set(re.findall(r"\w+", t.lower()))
    for b in src["body"]:
        if len(out) >= 140: break
        if not isinstance(b, str): continue
        b = b.strip(); head = b[:len(out) + 20]
        if len(W(out) & W(head)) > 0.5 * max(1, len(W(out))):
            if len(b) > len(out): out = b
            continue
        out = out.rstrip() + ("" if out.rstrip()[-1:] in ".!?…" else ".") + " " + b
    return clean(re.sub(r"\*+", "", out))

def seo_meta():
    """Заголовки, описи, картинки для соцмереж і хлібні крихти для кожної сторінки."""
    D = lambda lang: f"img/og/og-default-{lang}.jpg"
    M = {}
    M["index.html"] = dict(kind="home", brand=False,
        t=UE("Альянс Ветеранів: реабілітація і адаптивний спорт для ветеранів", "Veterans Alliance: rehabilitation and adaptive sports for veterans"),
        d=UE("Ветерани, які пройшли війну, допомагають пораненим побратимам і цивільним повернутися до життя: реабілітація, адаптивний спорт, міжнародне право.",
             "Veterans who went through the war help wounded comrades and civilians return to a full life: rehabilitation, adaptive sports and international law."))
    M["dialnist.html"] = dict(kind="collection", t=UE("Діяльність: чотири напрями роботи", "Our work: four areas"),
        d=UE("Чотири напрями Альянсу Ветеранів: міжнародна співпраця, стійкість та відновлення, розвиток людського капіталу і гуманітарна допомога.",
             "Four areas of Veterans Alliance work: international cooperation, resilience and recovery, human capital development and humanitarian aid."),
        crumbs=[(UE("Діяльність", "Our work"), None)], og="d-hero")
    M["pro-nas.html"] = dict(kind="about", t=UE("Про нас: команда ветеранів", "About us: a veteran-led team"),
        d=UE("Альянс Ветеранів очолюють ветерани російсько-української війни. Місія, цінності і люди громадської організації та благодійного фонду.",
             "Veterans Alliance is led by veterans of the Russian-Ukrainian war. The mission, values and people of the NGO and the charitable foundation."),
        crumbs=[(UE("Про нас", "About us"), None)], og="slide-hub")
    M["novyny.html"] = dict(kind="collection", t=UE("Новини", "News"),
        d=UE("Новини Альянсу Ветеранів: адаптивний гірськолижний спорт, реабілітація ветеранів у США, міжнародна співпраця, нагороди та події.",
             "Veterans Alliance news: adaptive skiing, rehabilitation of veterans in the US, international cooperation, awards and events."),
        crumbs=[(UE("Новини", "News"), None)])
    M["pidtrymaty.html"] = dict(kind="support", t=UE("Підтримати ветеранів: реквізити", "Donate: bank details"),
        d=UE("Реквізити ГО «Альянс Ветеранів» і благодійного фонду для переказів у гривні та валюті, а також онлайн-оплата карткою через PayHub.",
             "Bank details of NGO Veterans Alliance and its charitable foundation for UAH and foreign currency transfers, plus online card payment via PayHub."),
        crumbs=[(UE("Підтримати", "Donate"), None)])
    M["kontakty.html"] = dict(kind="contact", t=UE("Контакти", "Contacts"),
        d=UE("Пошта для загальних запитів, партнерств і медіа, телефон та адреса Альянсу Ветеранів у Києві. Як стати партнером організації.",
             "Emails for general, partnership and media enquiries, phone and address of Veterans Alliance in Kyiv. How to become a partner."),
        crumbs=[(UE("Контакти", "Contacts"), None)])
    M["zvitnist.html"] = dict(kind="page", t=UE("Звітність", "Reports"),
        d=UE("Річні та фінансові звіти ГО «Альянс Ветеранів» і благодійного фонду «Альянс Ветеранів».",
             "Annual and financial reports of NGO Veterans Alliance and the Veterans Alliance charitable foundation."),
        crumbs=[(UE("Звітність", "Reports"), None)])
    for dd in DIRECTIONS:
        de = den(dd)
        M[f"napryamky/{dd['slug']}.html"] = dict(kind="direction", t=UE(dd["title"], de["title"]),
            d=UE(seo.cut(clean(dd["short"])), seo.cut(de["short"])), og=dd["cover"],
            crumbs=[(UE("Діяльність", "Our work"), "dialnist.html"), (UE(dd["title"], de["title"]), None)])
    for n in NEWS:
        ne = nen(n); cat = n["cats"][0]
        st = SHORT.get(n["img"], (clean(n["title"]), ne["title"]))
        st = (clean(n["seo_title"]) or st[0], ne.get("seo_title") or n["seo_title"] or st[1])
        M[f"novyny/{n['slug']}.html"] = dict(kind="article", t=UE(clean(n["title"]), ne["title"]), st=UE(*st),
            d=UE(seo.cut(clean(n["seo_desc"]) or desc_src(n)), seo.cut(ne.get("seo_desc") or n["seo_desc"] or desc_src(n, True))), og=n["img"], date=n["date"],
            section=UE(CATS[cat], CATS_EN[cat]), img_full=rel(n["img"]), words=words(n["body"]),
            crumbs=[(UE("Новини", "News"), "novyny.html"), (UE(clean(n["title"]), ne["title"]), None)])
    for path, m in M.items():
        m["og_path_uk"] = f"img/og/{m['og']}.jpg" if m.get("og") else D("uk")
        m["og_path_en"] = f"img/og/{m['og']}.jpg" if m.get("og") else D("en")
    return M

def og_crop(key):
    """Обкладинка 1200×630 для соцмереж і пошуку з фото сторінки."""
    from PIL import Image
    out = os.path.join(DIST, "img", "og", key + ".jpg")
    if os.path.exists(out): return
    src = abs_path(key)
    im = Image.open(src).convert("RGB"); w, h = im.size
    tw, th = 1200, 630
    if w / h > tw / th:
        nw = int(h * tw / th); x = (w - nw) // 2; im = im.crop((x, 0, x + nw, h))
    else:
        nh = int(w * th / tw); y = max(0, int((h - nh) * 0.3)); im = im.crop((0, y, w, y + nh))
    im = im.resize((tw, th), Image.LANCZOS)
    im.save(out, "JPEG", quality=84, optimize=True, progressive=True)

def keep_together(html_text):
    """Нерозривні пробіли у видимому тексті: «вул. Басейна», «Київ, 01024», «5B Baseina St»."""
    pairs = [("вул. Басейна", "вул.&nbsp;Басейна"), ("Київ, 01024", "Київ,&nbsp;01024"), ("5B Baseina St", "5B&nbsp;Baseina&nbsp;St"), ("01024, 5B", "01024,&nbsp;5B")]
    def fix(m):
        t = m.group(0)
        for a, b in pairs: t = t.replace(a, b)
        return t
    return re.sub(r">[^<]+<", fix, html_text)

def to_en_tree(html_text):
    """Сторінка для /en/: файли сайту лежать на рівень вище."""
    return re.sub(r'(?<=["\s,])((?:\.\./)*)(?=(?:img/|assets/|fonts/|favicon\.ico|site\.webmanifest))', r"../\1", html_text)

def p_404():
    R = seo.SITE + "/"
    body = f'''<section class="phero"><div class="wrap">
<h1 class="t-h1">{L("Такої сторінки немає", "This page does not exist")}</h1>
<p class="t-lead">{L("Можливо, адреса змінилася або в ній помилка. Почніть з головної або перегляньте новини.", "The address may have changed or contain a typo. Start from the home page or browse the news.")}</p>
<div class="hero-act" style="margin-top:32px"><a class="btn btn-blue" href="{R}index.html">{L("На головну", "Home page")}</a><a class="btn btn-line" href="{R}novyny.html">{L("Новини", "News")}</a></div>
</div></section>'''
    return page(R, "", "", "", body)

def build():
    global LANG, META, ASSET_V
    for sub in ("assets", "napryamky", "novyny", "en/napryamky", "en/novyny", "img/og"):
        os.makedirs(os.path.join(DIST, sub), exist_ok=True)
    st = os.path.join(HERE, "static")
    with open(os.path.join(DIST, "assets", "style.css"), "w") as f:
        f.write(open(os.path.join(st, "style.css")).read() + "\n" + open(os.path.join(st, "components.css")).read())
    shutil.copy(os.path.join(st, "site.js"), os.path.join(DIST, "assets", "site.js"))
    import hashlib
    ASSET_V = hashlib.sha1(open(os.path.join(DIST, "assets", "style.css"), "rb").read() + open(os.path.join(DIST, "assets", "site.js"), "rb").read()).hexdigest()[:8]
    # панель: та сама версія у посиланнях на app.js і app.css, щоб після оновлення не відкривалась стара
    zp = os.path.join(DIST, "zgraia-k7q2")
    if os.path.isdir(zp):
        zv = hashlib.sha1(open(os.path.join(zp, "app.js"), "rb").read() + open(os.path.join(zp, "app.css"), "rb").read()).hexdigest()[:8]
        for zn in ("index.html", "preview.html"):
            zi = os.path.join(zp, zn)
            if not os.path.exists(zi): continue
            zh = open(zi, encoding="utf-8").read()
            def zsub(m):
                v = hashlib.sha1(open(os.path.join(zp, m.group(2)), "rb").read()).hexdigest()[:8] if os.path.exists(os.path.join(zp, m.group(2))) else zv
                return f'{m.group(1)}="{m.group(2)}?v={v}"'
            zh2 = re.sub(r'(href|src)="([\w-]+\.(?:css|js))(?:\?v=[0-9a-f]+)?"', zsub, zh)
            if zh2 != zh: open(zi, "w", encoding="utf-8").write(zh2)
    META = seo_meta()
    for m in META.values():
        if m.get("og"): og_crop(m["og"])
    makers = {"index.html": p_home, "dialnist.html": p_directions, "pro-nas.html": p_about, "novyny.html": p_news,
              "pidtrymaty.html": p_support, "kontakty.html": p_contacts, "zvitnist.html": p_reports}
    for dd in DIRECTIONS: makers[f"napryamky/{dd['slug']}.html"] = (lambda dd=dd: p_direction(dd))
    for i, n in enumerate(NEWS): makers[f"novyny/{n['slug']}.html"] = (lambda i=i, n=n: p_article(i, n))
    # прибрати сторінки новин, яких більше немає або які приховали в панелі
    import glob
    keep = {f"novyny/{n['slug']}.html" for n in NEWS}
    for sub in ("", "en/"):
        for f in glob.glob(os.path.join(DIST, sub + "novyny", "*.html")):
            if os.path.relpath(f, os.path.join(DIST, sub)).replace(os.sep, "/") not in keep:
                os.remove(f)
    # зменшені копії фото, оригінал яких видалили в панелі
    for f in glob.glob(os.path.join(DIST, "img", "up", "**", "*-[49][86]0.webp"), recursive=True):
        base = re.sub(r"-(480|960)\.webp$", "", f)
        if not glob.glob(glob.escape(base) + ".*"): os.remove(f)
    count = 0
    for lang in ("uk", "en"):
        LANG = lang
        for path, fn in makers.items():
            CUR["path"] = path
            m = META[path]; m["og_path"] = m["og_path_" + lang]
            out = keep_together(fn())
            target = path if lang == "uk" else "en/" + path
            if lang == "en": out = to_en_tree(out)
            with open(os.path.join(DIST, target), "w") as f: f.write(out)
            count += 1
    # 404: one page, absolute links, never indexed
    LANG = "uk"; CUR["path"] = "404.html"
    META["404.html"] = dict(kind="page", index=False, alternates=False, jsonld=False, t=UE("Сторінку не знайдено", "Page not found"),
                            d=UE("Такої сторінки немає на сайті Альянсу Ветеранів.", "This page does not exist on the Veterans Alliance website."),
                            og_path="img/og/og-default-uk.jpg")
    with open(os.path.join(DIST, "404.html"), "w") as f: f.write(p_404())
    # sitemap, robots, rss, manifest
    pages = {k: v for k, v in META.items() if k != "404.html"}
    with open(os.path.join(DIST, "sitemap.xml"), "w") as f: f.write(seo.sitemap(pages))
    with open(os.path.join(DIST, "robots.txt"), "w") as f: f.write(seo.robots())
    for lang in ("uk", "en"):
        items = [(META[f"novyny/{n['slug']}.html"]["t"][lang], f"novyny/{n['slug']}.html", n["date"], META[f"novyny/{n['slug']}.html"]["d"][lang]) for n in NEWS]
        with open(os.path.join(DIST, ("en/" if lang == "en" else "") + "rss.xml"), "w") as f: f.write(seo.rss(items, lang))
    with open(os.path.join(DIST, "site.webmanifest"), "w") as f: f.write(seo.manifest())
    print(count, "pages", "(prod)" if seo.PROD else "(preview, noindex)", seo.SITE)

if __name__ == "__main__":
    build()
