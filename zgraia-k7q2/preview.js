'use strict';
/* Попередній перегляд новини. Сторінка відкривається лише всередині панелі (того ж сайту),
   дані отримує повідомленням від неї і будує розмітку тільки через textContent. */
(() => {
  let ok = false;
  try { ok = window.parent !== window && window.parent.location.origin === location.origin; } catch (e) { ok = false; }
  if (!ok) { document.documentElement.textContent = ''; return; }

  const $ = document.getElementById('pv');
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v === null || v === undefined || v === false) continue; if (k === 'class') el.className = v; else el.setAttribute(k, String(v)); }
    for (const c of kids.flat(Infinity)) { if (c === null || c === undefined || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
    return el;
  };
  const NS = 'http://www.w3.org/2000/svg';
  const ic = paths => { const s = document.createElementNS(NS, 'svg'); [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.6'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach(([k, v]) => s.setAttribute(k, v)); paths.forEach(d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); }); return s; };
  const IC = { cal: ['M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10.5a2.5 2.5 0 0 1-2.5 2.5H6a2.5 2.5 0 0 1-2.5-2.5V7.5A2.5 2.5 0 0 1 6 5z', 'M3.5 10h17M8 3v4M16 3v4'], clock: ['M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17z', 'M12 7.5V12l3 2'], file: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5M9 13h6M9 17h4'], out: ['M7 17L17 7M8 7h9v9'], down: ['M12 4v11M7 10l5 5 5-5M5 20h14'] };
  const MU = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
  const ME = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const date = (s, en) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return ''; return en ? `${ME[+m[2] - 1]} ${+m[3]}, ${m[1]}` : `${+m[3]} ${MU[+m[2] - 1]} ${m[1]}`; };
  const clean = t => String(t || '').replace(/[<>]/g, '').replace(/—/g, '–');
  const inline = t => {
    const out = []; const re = /\*\*(.+?)\*\*|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/g; let last = 0, m; t = clean(t);
    while ((m = re.exec(t))) { if (m.index > last) out.push(t.slice(last, m.index)); out.push(m[1] !== undefined ? h('strong', {}, m[1]) : h('em', {}, m[2])); last = re.lastIndex; }
    if (last < t.length) out.push(t.slice(last)); return out;
  };
  const prose = body => (body || []).map(b => {
    if (typeof b === 'string') return h('p', {}, inline(b));
    if (b && b.items) return [b.list ? h('h3', {}, inline(b.list)) : null, h(b.ordered ? 'ol' : 'ul', {}, b.items.map(i => h('li', {}, inline(i))))];
    if (b && b.quote !== undefined) return h('blockquote', {}, h('p', {}, inline(b.quote)), b.who ? h('cite', {}, inline(b.who)) : null);
    return null;
  });
  const words = body => (body || []).map(b => typeof b === 'string' ? b : b.items ? (b.list || '') + ' ' + b.items.join(' ') : (b.quote || '') + ' ' + (b.who || '')).join(' ').split(/\s+/).filter(Boolean).length;

  function render(d) {
    const en = d.lang === 'en';
    document.documentElement.lang = en ? 'en' : 'uk';
    document.documentElement.setAttribute('data-lang', en ? 'en' : 'uk');
    const pick = o => (o && (en ? (o.en || o.uk) : o.uk)) || '';
    const n = d.news; const body = en && n.body.en && n.body.en.length ? n.body.en : n.body.uk;
    const mins = Math.max(1, Math.round(words(body) / (en ? 200 : 180)));
    const title = pick(n.title) || (en ? 'Untitled' : 'Без назви');
    const alt = pick(n.img_alt) || title;
    let photo;
    if (d.img) {
      const img = h('img', { src: d.img, alt, decoding: 'async' });
      photo = h('div', { class: 'media ' + (d.portrait ? 'art-portrait' : 'art-cover') });
      photo.append(img);
      img.addEventListener('load', () => { const r = img.naturalWidth / img.naturalHeight; if (!d.portrait && r < 1.2) { d.portrait = true; render(d); return; } photo.style.aspectRatio = r.toFixed(4); });
    } else photo = h('div', { class: 'pv-ph' }, en ? 'No photo yet' : 'Фото ще не додано');
    const head = [h('nav', { class: 'crumbs' }, h('a', {}, en ? 'Home' : 'Головна'), h('span', {}, '/'), h('a', {}, en ? 'News' : 'Новини')),
      h('div', { class: 'pills' }, (n.cats || []).map(c => h('a', { class: 'cat-pill' }, (en ? d.cats.en : d.cats.uk)[c] || c))),
      h('h1', { class: 't-h1' }, clean(title))];
    const meta = h('div', { class: 'art-meta' },
      h('span', { class: 'mi' }, ic(IC.cal), h('time', {}, date(n.date, en))),
      h('span', { class: 'mi' }, ic(IC.clock), en ? `${mins} min read` : `${mins} хв читання`));
    const hero = d.portrait && d.img
      ? h('div', { class: 'art-split' }, h('div', { class: 'art-hd' }, head, meta), photo)
      : [h('div', { class: 'art-head' }, head), photo, meta];
    const docs = (n.docs || []).length ? h('div', { class: 'docs' }, h('h2', { class: 't-h3' }, en ? 'Documents' : 'Документи'),
      h('div', { class: 'doc-list' }, n.docs.map(x => { const ext = (x.file.split('.').pop() || '').toUpperCase();
        return h('a', { class: 'doc' }, h('span', { class: 'doc-ic' }, ic(IC.file)), h('span', { class: 'doc-t' }, h('b', {}, clean(pick(x.name) || x.file)), h('small', {}, ext + (x.size ? ', ' + x.size : ''))), h('span', { class: 'doc-go' }, ic(ext === 'PDF' ? IC.out : IC.down))); }))) : null;
    const side = h('aside', { class: 'art-side' }, h('div', { class: 'side-card' }, h('h4', {}, en ? 'Support Veterans Alliance' : 'Підтримати роботу Альянсу'),
      h('p', {}, en ? 'Rehabilitation, adaptive sports and help for children rely on your support.' : 'Реабілітація, адаптивний спорт і допомога дітям тримаються на вашій підтримці.'), h('a', { class: 'btn btn-white' }, en ? 'Donate' : 'Підтримати')));
    $.replaceChildren(
      h('div', { class: 'pv-note' }, en ? 'Preview. The page will look like this after saving.' : 'Попередній перегляд. Після збереження сторінка виглядатиме так.'),
      h('section', { class: 'phero art-hero' }, h('div', { class: 'wrap' }, hero,
        h('div', { class: 'art' }, h('div', { class: 'art-main' }, h('div', { class: 'prose' }, prose(body)), docs), side))));
    document.querySelectorAll('.art-hero').forEach(s => { s.style.paddingBottom = '64px'; });
    window.scrollTo(0, 0);
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== window.parent) return;
    const d = e.data;
    if (!d || d.type !== 'zg-preview' || !d.news || !d.news.body) return;
    if (d.img && !/^(blob:|\.\.\/img\/)/.test(d.img)) d.img = '';
    render(d);
  });
  window.parent.postMessage({ type: 'zg-preview-ready' }, location.origin);
})();
