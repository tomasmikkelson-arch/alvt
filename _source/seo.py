# -*- coding: utf-8 -*-
"""SEO: адреси, мета-теги, Open Graph, JSON-LD, sitemap, robots, RSS.

Два режими збірки:
  python3 _source/build.py          прев'ю на GitHub Pages (noindex, адреса github.io)
  python3 _source/build.py --prod   робочий сайт (index, адреса SITE_PROD)
"""
import html, json, os, re
from datetime import date

E = html.escape
SITE_PREVIEW = "https://tomasmikkelson-arch.github.io/alvt"
SITE_PROD = "https://veterans-alliance.org"
PROD = False
SITE = SITE_PREVIEW
TODAY = date.today().isoformat()

BRAND = {"uk": "Альянс Ветеранів", "en": "Veterans Alliance"}
LOCALE = {"uk": "uk_UA", "en": "en_US"}


def configure(prod):
    global PROD, SITE
    PROD = prod
    SITE = SITE_PROD if prod else SITE_PREVIEW


def url(path, lang):
    """Повна адреса сторінки. index.html -> тека."""
    p = re.sub(r"(^|/)index\.html$", r"\1", path)
    return f"{SITE}/{'en/' if lang == 'en' else ''}{p}"


def asset(path):
    return f"{SITE}/{path}"


def cut(text, n=158):
    """Обрізає опис по межі слова."""
    t = re.sub(r"\s+", " ", text).strip()
    if len(t) <= n:
        return t
    t = t[:n].rsplit(" ", 1)[0].rstrip(",.;:–-")
    return t + "…"


def title_of(m, lang):
    t = m.get("st", m["t"])[lang]
    full = f"{t} | {BRAND[lang]}" if m.get("brand", True) else t
    return full if len(full) <= 70 or not m.get("brand", True) else t


# ---------------- structured data ----------------
def org_node(c, lang):
    """c: контакти й тексти з data.py"""
    street_uk, city_uk = c["street_uk"], c["city_uk"]
    return {
        "@type": "NGO",
        "@id": SITE + "/#org",
        "name": BRAND[lang],
        "alternateName": [x for x in ("Альянс Ветеранів", "Veterans Alliance", "ГО «Альянс Ветеранів»", "Обʼєднання «Альянс Ветеранів»") if x != BRAND[lang]],
        "url": SITE + "/",
        "logo": {"@type": "ImageObject", "url": asset("assets/logo-512.png"), "width": 512, "height": 512},
        "image": asset(f"img/og/og-default-{lang}.jpg"),
        "description": c["mission"][lang],
        "slogan": "Обʼєднані заради життя" if lang == "uk" else "United for life",
        "email": c["general"],
        "telephone": c["tel"],
        "address": {
            "@type": "PostalAddress",
            "streetAddress": street_uk if lang == "uk" else c["street_en"],
            "addressLocality": city_uk if lang == "uk" else c["city_en"],
            "postalCode": c["zip"],
            "addressCountry": "UA",
        },
        "contactPoint": [
            {"@type": "ContactPoint", "contactType": "general enquiries", "email": c["general"], "telephone": c["tel"], "availableLanguage": ["uk", "en"]},
            {"@type": "ContactPoint", "contactType": "partnerships", "email": c["partnership"], "availableLanguage": ["uk", "en"]},
            {"@type": "ContactPoint", "contactType": "media", "email": c["media"], "availableLanguage": ["uk", "en"]},
        ],
        "sameAs": c["same_as"],
    }


def website_node(lang):
    return {
        "@type": "WebSite",
        "@id": SITE + "/#website",
        "url": SITE + "/",
        "name": BRAND[lang],
        "inLanguage": ["uk", "en"],
        "publisher": {"@id": SITE + "/#org"},
    }


PAGE_TYPE = {"home": "WebPage", "page": "WebPage", "about": "AboutPage", "contact": "ContactPage",
             "collection": "CollectionPage", "article": "WebPage", "direction": "WebPage", "support": "WebPage"}


def graph(m, path, lang, c):
    u = url(path, lang)
    img = asset(m["og_path"])
    nodes = [org_node(c, lang), website_node(lang)]
    wp = {
        "@type": PAGE_TYPE.get(m["kind"], "WebPage"),
        "@id": u + "#webpage",
        "url": u,
        "name": title_of(m, lang),
        "description": m["d"][lang],
        "inLanguage": lang,
        "isPartOf": {"@id": SITE + "/#website"},
        "about": {"@id": SITE + "/#org"},
        "primaryImageOfPage": {"@type": "ImageObject", "url": img, "width": 1200, "height": 630},
    }
    if m.get("crumbs"):
        items = [{"@type": "ListItem", "position": 1, "name": "Головна" if lang == "uk" else "Home", "item": url("index.html", lang)}]
        for i, (names, p) in enumerate(m["crumbs"], start=2):
            it = {"@type": "ListItem", "position": i, "name": names[lang]}
            if p:
                it["item"] = url(p, lang)
            items.append(it)
        nodes.append({"@type": "BreadcrumbList", "@id": u + "#breadcrumb", "itemListElement": items})
        wp["breadcrumb"] = {"@id": u + "#breadcrumb"}
    nodes.append(wp)
    if m["kind"] == "article":
        art = {
            "@type": "NewsArticle",
            "@id": u + "#article",
            "headline": m["t"][lang][:110],
            "description": m["d"][lang],
            "image": [img] + ([asset(m["img_full"])] if m.get("img_full") else []),
            "datePublished": m["date"],
            "dateModified": m["date"],
            "inLanguage": lang,
            "articleSection": m["section"][lang],
            "author": {"@type": "Organization", "name": BRAND[lang], "url": SITE + "/"},
            "publisher": {"@id": SITE + "/#org"},
            "mainEntityOfPage": {"@id": u + "#webpage"},
            "isAccessibleForFree": True,
        }
        if m.get("words"):
            art["wordCount"] = m["words"]
        nodes.append(art)
    return json.dumps({"@context": "https://schema.org", "@graph": nodes}, ensure_ascii=False, separators=(",", ":"))


# ---------------- head ----------------
def head(m, path, lang, A, c):
    """Мета-теги для <head>. A — відносний шлях до кореня сайту (для файлів)."""
    t = {l: title_of(m, l) for l in ("uk", "en")}
    d = m["d"]
    canon = url(path, lang)
    img = asset(m["og_path"])
    robots = "index, follow, max-image-preview:large, max-snippet:-1" if (PROD and m.get("index", True)) else "noindex, nofollow"
    out = [
        f"<title>{E(t[lang])}</title>",
        f'<meta name="description" content="{E(d[lang])}">',
        f'<meta name="robots" content="{robots}">',
        f'<link rel="canonical" href="{canon}">',
    ]
    if m.get("alternates", True):
        out += [
            f'<link rel="alternate" hreflang="uk" href="{url(path, "uk")}">',
            f'<link rel="alternate" hreflang="en" href="{url(path, "en")}">',
            f'<link rel="alternate" hreflang="x-default" href="{url(path, "uk")}">',
        ]
    out += [
        f'<meta name="title-uk" content="{E(t["uk"])}"><meta name="title-en" content="{E(t["en"])}">',
        f'<meta name="desc-uk" content="{E(d["uk"])}"><meta name="desc-en" content="{E(d["en"])}">',
        f'<meta property="og:type" content="{"article" if m["kind"] == "article" else "website"}">',
        f'<meta property="og:site_name" content="{BRAND[lang]}">',
        f'<meta property="og:locale" content="{LOCALE[lang]}">',
        f'<meta property="og:locale:alternate" content="{LOCALE["en" if lang == "uk" else "uk"]}">',
        f'<meta property="og:url" content="{canon}">',
        f'<meta property="og:title" content="{E(m["t"][lang])}">',
        f'<meta property="og:description" content="{E(d[lang])}">',
        f'<meta property="og:image" content="{img}">',
        '<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
        f'<meta property="og:image:alt" content="{E(m.get("og_alt", {}).get(lang) or m["t"][lang])}">',
    ]
    if m["kind"] == "article":
        out += [f'<meta property="article:published_time" content="{m["date"]}">',
                f'<meta property="article:section" content="{E(m["section"][lang])}">']
    out += [
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{E(m["t"][lang])}">',
        f'<meta name="twitter:description" content="{E(d[lang])}">',
        f'<meta name="twitter:image" content="{img}">',
        f'<meta name="theme-color" content="{"#3B4AF0" if m["kind"] == "home" else "#FFFFFF"}">',
        f'<link rel="icon" href="{A}favicon.ico" sizes="32x32"><link rel="icon" href="{A}assets/favicon.svg" type="image/svg+xml">',
        f'<link rel="apple-touch-icon" href="{A}assets/apple-touch-icon.png"><link rel="manifest" href="{A}site.webmanifest">',
        f'<link rel="alternate" type="application/rss+xml" title="{BRAND[lang]}" href="{SITE}/{"en/" if lang == "en" else ""}rss.xml">',
    ]
    if m["kind"] == "home":
        v = c.get("verify") or {}
        if v.get("google"): out.append(f'<meta name="google-site-verification" content="{E(v["google"])}">')
        if v.get("bing"): out.append(f'<meta name="msvalidate.01" content="{E(v["bing"])}">')
    if m.get("jsonld", True):
        out.append(f'<script type="application/ld+json">{graph(m, path, lang, c)}</script>')
    return "\n".join(out)


# ---------------- files ----------------
def sitemap(metas):
    newest = max((m["date"] for m in metas.values() if m.get("date")), default=TODAY)
    rows = []
    for path, m in metas.items():
        if not m.get("index", True):
            continue
        last = m.get("date") or (newest if m["kind"] in ("home", "collection") else None)
        alts = "".join(f'<xhtml:link rel="alternate" hreflang="{h}" href="{url(path, l)}"/>' for h, l in (("uk", "uk"), ("en", "en"), ("x-default", "uk")))
        imgs = []
        for k in ("og_path_uk", "img_full"):
            if m.get(k) and asset(m[k]) not in imgs: imgs.append(asset(m[k]))
        img = "".join(f"<image:image><image:loc>{i}</image:loc></image:image>" for i in imgs)
        for lang in ("uk", "en"):
            rows.append(f"<url><loc>{url(path, lang)}</loc>{f'<lastmod>{last}</lastmod>' if last else ''}{alts}{img}</url>")
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
            + "\n".join(rows) + "\n</urlset>\n")


def robots():
    return f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n"


def rss(items, lang):
    """items: [(title, path, date, description)]"""
    from email.utils import format_datetime
    from datetime import datetime, timezone
    def rfc(d):
        y, mo, da = map(int, d.split("-"))
        return format_datetime(datetime(y, mo, da, 9, 0, tzinfo=timezone.utc))
    its = "".join(
        f"<item><title>{E(t)}</title><link>{url(p, lang)}</link><guid isPermaLink=\"true\">{url(p, lang)}</guid>"
        f"<pubDate>{rfc(d)}</pubDate><description>{E(ds)}</description></item>\n" for t, p, d, ds in items)
    home = url("index.html", lang)
    title = BRAND[lang] + (": новини" if lang == "uk" else ": news")
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>\n'
            f"<title>{E(title)}</title><link>{home}</link><language>{lang}</language>"
            f'<description>{E(BRAND[lang])}</description><atom:link href="{SITE}/{"en/" if lang == "en" else ""}rss.xml" rel="self" type="application/rss+xml"/>\n'
            + its + "</channel></rss>\n")


def manifest():
    return json.dumps({
        "name": "Альянс Ветеранів", "short_name": "Альянс Ветеранів", "lang": "uk",
        "start_url": "./", "scope": "./", "display": "browser",
        "background_color": "#FFFFFF", "theme_color": "#3B4AF0",
        "icons": [{"src": "assets/icon-192.png", "sizes": "192x192", "type": "image/png"},
                  {"src": "assets/icon-512.png", "sizes": "512x512", "type": "image/png"},
                  {"src": "assets/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}],
    }, ensure_ascii=False, indent=2)
