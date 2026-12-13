# -*- coding: utf-8 -*-
"""Читає content/site.json (його редагує панель керування) і готує дані для build.py.

Усі рядки чистяться: без кутових дужок (жодного HTML з панелі), прямі лапки замінюються
типографськими, посилання пропускаються лише з дозволеними схемами. Приховані записи
(hidden: true) на сайт не потрапляють.
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "content", "site.json")
SITE = json.load(open(SRC, encoding="utf-8"))

URL_KEYS = {"url", "link", "href", "instagram", "facebook", "linkedin", "youtube", "pay", "file"}
URL_OK = re.compile(r"^(https://|http://|mailto:|tel:|novyny/|napryamky/|files/|[a-z0-9-]+\.html)", re.I)

def _clean(v, key=None):
    if isinstance(v, str):
        v = v.replace("<", "").replace(">", "").replace('"', "”").replace("\r", "").strip()
        if key in URL_KEYS and v and not URL_OK.match(v):
            return "#"
        return v
    if isinstance(v, list):
        return [_clean(x, key) for x in v]
    if isinstance(v, dict):
        return {k: _clean(x, k) for k, x in v.items()}
    return v

S = _clean(SITE)
vis = lambda xs: [x for x in xs if not x.get("hidden")]
uk = lambda d: d.get("uk", "") if isinstance(d, dict) else d
en = lambda d: (d.get("en") or d.get("uk", "")) if isinstance(d, dict) else d

# ---------- як було в data.py / data_en.py ----------
# шляхи до завантажених фото: лише всередині img/up/, без виходу за межі папки
IMG = {k: v for k, v in S["img"].items() if re.match(r"^[\w-]+$", k) and (not str(v).startswith("@") or re.match(r"^@up/[a-z]+/[\w.-]+\.(webp|jpg|jpeg|png)$", v))}
ORIG = S["raw"]["ORIG"]
CATS, CATS_EN = S["cats"]["uk"], S["cats"]["en"]
T = S["texts"]
SLOGAN, SLOGAN_EN = uk(T["slogan"]), en(T["slogan"])
ABOUT_LEAD, ABOUT_LEAD_EN = uk(T["about_lead"]), en(T["about_lead"])
MISSION, MISSION_EN = uk(T["mission"]), en(T["mission"])
IMPACT, IMPACT_EN = uk(T["impact"]), en(T["impact"])
DIRECTIONS_INTRO, DIRECTIONS_INTRO_EN = S["raw"]["DIRECTIONS_INTRO"], S["raw"]["DIRECTIONS_INTRO_EN"]
DIRECTIONS, DIRECTIONS_EN = S["raw"]["DIRECTIONS"], S["raw"]["DIRECTIONS_EN"]

C = S["contacts"]
CONTACTS = {k: v for k, v in C.items() if k not in ("address", "socials")}
SOCIALS = [x for x in vis(C.get("socials", [])) if x.get("url")]
VIDEO = S.get("video", {"url": "", "img": "video"})
CONTACTS["youtube"] = VIDEO.get("url", "")
_m = re.search(r"(?:v=|youtu\.be/|shorts/|embed/)([\w-]{11})", VIDEO.get("url", ""))
VIDEO_ID = _m.group(1) if _m else ""
CONTACTS["address"] = uk(C["address"])
ADDRESS_EN = en(C["address"])
YEARS = S.get("footer", {}).get("years", "")

FACTS, FACTS_EN, FACTS_SUF_EN = [], [], []
for f in vis(S["facts"]):
    FACTS.append({"n": f["n"], "pre": "", "suf": uk(f["suf"]), "t": uk(f["text"]), "src": f.get("src", "")})
    FACTS_EN.append(en(f["text"])); FACTS_SUF_EN.append(en(f["suf"]))

PEOPLE, PEOPLE_EN, HOME_VETS, PEOPLE_STYLE = {}, {}, [], {}
for g in vis(S["people"]):
    items = vis(g["items"])
    if not items: continue
    gk = uk(g["group"])
    while gk in PEOPLE: gk += " "
    PEOPLE_STYLE[gk] = g.get("style") or "people"
    PEOPLE[gk] = [{"name": uk(p["name"]), "role": uk(p["role"]), "img": p.get("img", ""), "about": uk(p["about"]) or []} for p in items]
    PEOPLE_EN[gk] = [en(g["group"]), [[en(p["name"]), en(p["role"]), en(p["about"]) or []] for p in items]]
    for i, p in enumerate(items):
        if p.get("home"): HOME_VETS.append((PEOPLE[gk][i], PEOPLE_EN[gk][1][i]))

NEWS, NEWS_EN = [], {}
for n in sorted(vis(S["news"]), key=lambda n: n["date"], reverse=True):
    NEWS.append({"slug": n["slug"], "cats": n["cats"] or ["general"], "date": n["date"], "img": n["img"],
                 "title": uk(n["title"]), "lead": uk(n["lead"]), "body": uk(n["body"]) or [],
                 "seo_title": uk(n.get("seo_title", "")), "seo_desc": uk(n.get("seo_desc", "")),
                 "docs": [x for x in n.get("docs", []) if re.match(r"^files/news/[\w.-]+$", x.get("file", ""))]})
    NEWS_EN[n["slug"]] = {"title": en(n["title"]), "lead": en(n["lead"]), "body": en(n["body"]) or uk(n["body"]) or [],
                          "seo_title": en(n.get("seo_title", "")), "seo_desc": en(n.get("seo_desc", ""))}

GALLERY = vis(S.get("gallery", []))
PARTNERS = vis(S["partners"])

ORGS, ORGS_EN = [], {}
for o in vis(S["orgs"]):
    cards = vis(o.get("pay_cards", []))
    accounts = [a for a in vis(o.get("accounts", [])) if a.get("rows")]
    o["id"] = re.sub(r"[^a-z0-9-]", "", str(o.get("id", "")).lower()) or f"org{len(ORGS) + 1}"
    ORGS.append({"id": o["id"], "name": uk(o["name"]), "short": uk(o["short"]), "accounts": accounts,
                 "note": o.get("note", ""), "pay": cards[0]["link"] if cards else "", "cards": cards})
    ORGS_EN[o["id"]] = (en(o["name"]), en(o["short"]))

REPORTS = sorted(vis(S.get("reports", [])), key=lambda r: str(r.get("year", "")), reverse=True)

# описи фото для незрячих (alt), задаються в панелі біля фото: ключ фото -> {uk, en}
ALT = {}
def _alt(item):
    a = item.get("img_alt")
    if item.get("img") and isinstance(a, dict) and (a.get("uk") or a.get("en")): ALT[item["img"]] = a
for _x in S["news"] + S.get("gallery", []) + [p for g in S["people"] for p in g["items"]]: _alt(_x)
if isinstance(S.get("video"), dict): _alt(S["video"])
