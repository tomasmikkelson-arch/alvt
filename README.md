# Альянс Ветеранів, редизайн сайту

Статичний сайт (HTML, CSS, JavaScript), українська та англійська версії. Мова перемикається миттєво, без перезавантаження, і разом з нею змінюється адреса сторінки: `/pro-nas.html` ↔ `/en/pro-nas.html`.

Сайт лежить у корені репозиторію і відкривається через GitHub Pages: Settings → Pages → Deploy from a branch → `main` / `(root)`.

## Як оновити

Увесь контент (новини, напрями, команда, реквізити, контакти) у `_source/data.py` та англійські тексти в `_source/data_en.py`. Заголовки й описи для пошуку зібрані в `_source/build.py` (функція `seo_meta` і словник `SHORT`).

```
python3 _source/build.py          # прев'ю на GitHub Pages
python3 _source/build.py --prod   # робочий сайт на veterans-alliance.org
```

Скрипт перезбирає всі сторінки обома мовами в корені репозиторію. Фото лежать у `img/`, обкладинки для соцмереж у `img/og/`.

## SEO

- окрема адреса для кожної мовної версії, `hreflang` (uk, en, x-default) і `canonical` на кожній сторінці;
- унікальні `<title>` і `description` українською та англійською, короткі пошукові заголовки для довгих новин;
- Open Graph і Twitter Card з обкладинкою 1200×630 для кожної новини й напряму;
- структуровані дані JSON-LD: `NGO` з контактами й соцмережами, `WebSite`, `BreadcrumbList`, `NewsArticle` для новин, `AboutPage`, `ContactPage`, `CollectionPage`;
- `sitemap.xml` з мовними парами, `robots.txt`, RSS новин (`rss.xml`, `en/rss.xml`), `site.webmanifest`, favicon і іконки;
- сторінка `404.html`, розміри зображень у розмітці (без стрибків макета), лінива підгрузка фото.

Прев'ю на GitHub Pages закрите від індексації (`noindex`), щоб копія не конкурувала в Google з чинним сайтом організації. Збірка з `--prod` відкриває індексацію і ставить адреси `https://veterans-alliance.org`. Після запуску на домені варто додати сайт у Google Search Console і надіслати `sitemap.xml`.

## Шрифт

Onest (ліцензія SIL Open Font License, `fonts/OFL.txt`) лежить у `fonts/Onest-var.woff2`: один змінний файл з накресленнями 400–600, латиниця й кирилиця, 35 КБ. Сайт більше не звертається до Google Fonts.

Іконки й обкладинки за замовчуванням перегенеровує `_source/make_icons.py` (потрібні Playwright, Chrome і шрифт Onest).

Дизайн і розробка: Isychenko, https://isychenko.com/
