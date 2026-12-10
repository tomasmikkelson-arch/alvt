# -*- coding: utf-8 -*-
"""Завантажує фото з veterans-alliance.org у dist/img/*.webp (до 1600 px, якість 80).
Після цього python3 src/build.py підставить локальні файли замість посилань на старий сайт."""
import io, os, sys, urllib.request
from PIL import Image
from data import IMG, ORIG

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "img")
os.makedirs(OUT, exist_ok=True)
ok = 0
for key, path in IMG.items():
    dst = os.path.join(OUT, key + ".webp")
    if os.path.exists(dst):
        ok += 1; continue
    try:
        raw = urllib.request.urlopen(urllib.request.Request(ORIG + path, headers={"User-Agent": "Mozilla/5.0"}), timeout=30).read()
        im = Image.open(io.BytesIO(raw))
        im = im.convert("RGBA" if key.startswith("pt-") else "RGB")
        limit = 600 if key.startswith(("pt-", "p-")) else 1600
        im.thumbnail((limit, limit))
        im.save(dst, "WEBP", quality=80, method=6)
        ok += 1
    except Exception as e:
        print("fail", key, e, file=sys.stderr)
print(ok, "of", len(IMG), "images ready")
