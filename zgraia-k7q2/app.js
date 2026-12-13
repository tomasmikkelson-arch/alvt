/* Панель керування сайтом «Альянс Ветеранів».
 * Працює в браузері, без власного сервера: читає і зберігає content/site.json та файли
 * прямо в репозиторії GitHub через офіційний API. Вхід — особистий токен GitHub з доступом
 * лише до цього репозиторію. Токен живе тільки в sessionStorage цієї вкладки.
 * Після збереження GitHub Actions збирає сторінки, GitHub Pages публікує сайт.
 * Увесь вміст виводиться через textContent, без innerHTML.
 */
(() => {
'use strict';

/* ---------- налаштування ---------- */
const REPO = 'tomasmikkelson-arch/alvt';
const BRANCH = 'main';
const CONTENT = 'content/site.json';
const API = 'https://api.github.com';
const IDLE_MS = 2 * 60 * 60 * 1000; // вихід після 2 годин бездіяльності
const SITE_ROOT = '../';

/* ---------- стан ---------- */
let token = sessionStorage.getItem('zg-t') || '';
let data = null, loadedSha = null, original = '';
let pending = new Map(); // path -> {blob, base64?}
let previews = new Map(); // key -> objectURL
let view = 'home';
let lastActivity = Date.now();

/* ---------- DOM-помічник: лише textContent і атрибути ---------- */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const $app = document.getElementById('app');
const clear = el => { while (el.firstChild) el.firstChild.remove(); };
function toast(msg, kind) {
  const t = h('div', { class: 'toast ' + (kind || ''), role: 'status' }, msg);
  document.body.append(t); setTimeout(() => t.remove(), kind === 'bad' ? 9000 : 4500);
}

/* ---------- GitHub API ---------- */
async function gh(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: { 'Authorization': 'Bearer ' + token, 'Accept': opts.accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
    cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'
  });
  if (res.status === 401) { logout('Токен недійсний або прострочений. Увійдіть знову.'); throw new Error('401'); }
  if (!res.ok) { let m = ''; try { m = (await res.json()).message; } catch (e) {} throw new Error(res.status + ' ' + (m || res.statusText)); }
  return opts.accept === 'application/vnd.github.raw+json' ? res.text() : res.json();
}
const utf8b64 = s => { const b = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(bin); };
const blobB64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });

async function load() {
  const meta = await gh(`/repos/${REPO}/contents/${CONTENT}?ref=${BRANCH}`);
  const raw = await gh(`/repos/${REPO}/contents/${CONTENT}?ref=${BRANCH}`, { accept: 'application/vnd.github.raw+json' });
  loadedSha = meta.sha; original = raw; data = JSON.parse(raw);
  data.reports = data.reports || []; data.gallery = data.gallery || []; data.footer = data.footer || { years: '' };
}

async function publish() {
  const errs = validateAll();
  if (errs.length) { toast('Не збережено: ' + errs.slice(0, 3).join('; ') + (errs.length > 3 ? ' …' : ''), 'bad'); return; }
  const btn = document.getElementById('pub'); btn.disabled = true; btn.textContent = 'Зберігаю…';
  try {
    const cur = await gh(`/repos/${REPO}/contents/${CONTENT}?ref=${BRANCH}`);
    if (cur.sha !== loadedSha) throw new Error('Дані на сайті змінив хтось інший, поки ви редагували. Скопіюйте свої зміни, оновіть сторінку і внесіть їх ще раз.');
    const ref = await gh(`/repos/${REPO}/git/ref/heads/${BRANCH}`);
    const head = await gh(`/repos/${REPO}/git/commits/${ref.object.sha}`);
    const tree = [];
    for (const [path, f] of pending) {
      const b = await gh(`/repos/${REPO}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: f.base64 || await blobB64(f.blob), encoding: 'base64' }) });
      tree.push({ path, mode: '100644', type: 'blob', sha: b.sha });
    }
    const json = JSON.stringify(data, null, 1) + '\n';
    const jb = await gh(`/repos/${REPO}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: utf8b64(json), encoding: 'base64' }) });
    tree.push({ path: CONTENT, mode: '100644', type: 'blob', sha: jb.sha });
    const t = await gh(`/repos/${REPO}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: head.tree.sha, tree }) });
    const c = await gh(`/repos/${REPO}/git/commits`, { method: 'POST', body: JSON.stringify({ message: 'Панель: оновлено вміст сайту', tree: t.sha, parents: [head.sha] }) });
    await gh(`/repos/${REPO}/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
    const after = await gh(`/repos/${REPO}/contents/${CONTENT}?ref=${c.sha}`);
    loadedSha = after.sha; original = JSON.stringify(data); pending.clear(); markDirty();
    toast('Збережено. Сайт оновиться приблизно за 2–3 хвилини.', 'ok');
  } catch (e) {
    if (e.message !== '401') toast('Помилка збереження: ' + e.message, 'bad');
  } finally { btn.disabled = false; btn.textContent = 'Зберегти на сайті'; }
}

/* ---------- вхід ---------- */
function logout(msg) {
  token = ''; sessionStorage.removeItem('zg-t'); data = null; pending.clear();
  previews.forEach(u => URL.revokeObjectURL(u)); previews.clear();
  renderLogin(msg);
}
function renderLogin(msg) {
  clear($app);
  const inp = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'github_pat_…', 'aria-label': 'Токен' });
  const err = h('p', { class: 'err' }, msg || '');
  const go = async () => {
    const v = inp.value.trim();
    if (!/^(github_pat_[A-Za-z0-9_]{20,}|ghp_[A-Za-z0-9]{30,})$/.test(v)) { err.textContent = 'Це не схоже на токен GitHub.'; return; }
    token = v; inp.value = '';
    try {
      const repo = await gh(`/repos/${REPO}`);
      if (!repo.permissions || !repo.permissions.push) { token = ''; err.textContent = 'У токена немає права запису в репозиторій.'; return; }
      sessionStorage.setItem('zg-t', token);
      await start();
    } catch (e) { token = ''; err.textContent = e.message === '401' ? 'Токен не підходить.' : 'Не вдалося увійти: ' + e.message; }
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  $app.append(h('div', { class: 'login' }, h('div', { class: 'login-card' },
    h('h1', {}, 'Керування сайтом'),
    h('p', {}, 'Вставте особистий токен GitHub. Він зберігається лише в цій вкладці і зникає, щойно ви її закриєте.'),
    h('div', { class: 'field' }, inp), h('div', { class: 'actions mt12' }, h('button', { class: 'btn primary', onclick: go }, 'Увійти')), err,
    h('details', {}, h('summary', {}, 'Як отримати токен'),
      h('ol', {},
        h('li', {}, 'GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.'),
        h('li', {}, 'Repository access: Only select repositories → ' + REPO + '.'),
        h('li', {}, 'Permissions → Repository permissions → Contents: Read and write. Більше нічого не вмикайте.'),
        h('li', {}, 'Термін дії: до 90 днів. Токен не пересилайте і ніде не зберігайте у відкритому вигляді.')))
  )));
  inp.focus();
}

/* ---------- утиліти даних ---------- */
const U = (uk = '', en = '') => ({ uk, en });
const iso = () => new Date().toISOString().slice(0, 10);
const rid = () => Math.random().toString(36).slice(2, 7);
const TR = { а:'a',б:'b',в:'v',г:'h',ґ:'g',д:'d',е:'e',є:'ie',ж:'zh',з:'z',и:'y',і:'i',ї:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ь:'',ю:'iu',я:'ia',ʼ:'',"'":'' };
const slugify = s => s.toLowerCase().split('').map(c => TR[c] !== undefined ? TR[c] : c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'novyna-' + rid();
function imgUrl(key) {
  if (!key) return '';
  if (previews.has(key)) return previews.get(key);
  const v = (data.img || {})[key] || '';
  return SITE_ROOT + (v.startsWith('@') ? 'img/' + v.slice(1) : 'img/' + key + '.webp');
}
const okUrl = v => !v || /^(https:\/\/|http:\/\/|mailto:|tel:)/i.test(v) || /^(novyny|napryamky|files)\/[\w.\-/]+$/.test(v) || /^[a-z0-9-]+\.html(#[\w-]+)?$/.test(v);
const okEmail = v => /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(v);
function markDirty() {
  const n = (JSON.stringify(data) !== original ? 1 : 0) + pending.size;
  const d = document.getElementById('dirty');
  if (d) { d.textContent = n ? 'Є незбережені зміни' : 'Усе збережено'; d.classList.toggle('on', !!n); }
}
window.addEventListener('beforeunload', e => { if (data && (JSON.stringify(data) !== original || pending.size)) { e.preventDefault(); e.returnValue = ''; } });
['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, () => { lastActivity = Date.now(); }, { passive: true }));
setInterval(() => { if (token && Date.now() - lastActivity > IDLE_MS) logout('Сесію завершено через бездіяльність.'); }, 60000);

/* ---------- обробка зображень і файлів ---------- */
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
async function processImage(file, { webp, maxSide = 2400, logo = false }) {
  if (!IMG_TYPES.includes(file.type)) throw new Error('Підходять лише JPG, PNG або WebP.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Файл більший за 25 МБ.');
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  let w = bmp.width, hh = bmp.height;
  const limit = logo ? 600 : maxSide;
  const k = Math.min(1, limit / Math.max(w, hh));
  if (!webp && !logo && k === 1) return { blob: file, ext: file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg', w, h: hh };
  w = Math.round(w * k); hh = Math.round(hh * k);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
  const cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(bmp, 0, 0, w, hh);
  const type = webp ? 'image/webp' : (file.type === 'image/png' ? 'image/png' : 'image/jpeg');
  const blob = await new Promise(ok => cv.toBlob(ok, type, 0.9));
  return { blob, ext: type === 'image/webp' ? 'webp' : type === 'image/png' ? 'png' : 'jpg', w, h: hh };
}
async function addImage(file, folder, opts) {
  const r = await processImage(file, opts);
  const key = 'u-' + folder + '-' + iso().replace(/-/g, '') + '-' + rid();
  const rel = `up/${folder}/${key}.${r.ext}`;
  data.img[key] = '@' + rel;
  pending.set('img/' + rel, { blob: r.blob });
  previews.set(key, URL.createObjectURL(r.blob));
  return { key, ...r };
}
const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' МБ' : Math.max(1, Math.round(n / 1024)) + ' КБ';

/* ---------- поля ---------- */
function text(label, obj, key, o = {}) {
  const tag = o.area ? 'textarea' : 'input';
  const el = h(tag, { type: o.type || 'text', class: o.tall ? 'tall' : null, value: obj[key] ?? '', placeholder: o.ph || null, maxlength: o.hard || null });
  const cnt = o.max ? h('em', {}, '') : null;
  const upd = () => { if (cnt) { const n = el.value.length; cnt.textContent = n + ' / ' + o.max; cnt.classList.toggle('over', n > o.max); } };
  el.addEventListener('input', () => {
    obj[key] = o.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value;
    upd(); if (o.check) el.classList.toggle('invalid', !o.check(el.value)); if (o.on) o.on(); markDirty();
  });
  upd(); if (o.check && el.value) el.classList.toggle('invalid', !o.check(el.value));
  return h('div', { class: 'field' }, h('label', {}, h('span', {}, o.lang ? h('span', { class: 'lang' }, o.lang) : null, label), cnt), el, o.hint ? h('div', { class: 'hint' }, o.hint) : null);
}
function bi(label, obj, key, o = {}) {
  if (!obj[key] || typeof obj[key] !== 'object') obj[key] = U(obj[key] || '', '');
  return h('div', { class: 'row2' }, text(label, obj[key], 'uk', { ...o, lang: 'UA' }), text(label, obj[key], 'en', { ...o, lang: 'EN', hint: o.hintEn || (o.hint ? 'Якщо порожньо, буде показано українською' : null) }));
}
function linesBi(label, obj, key, hint) {
  const wrap = { uk: (obj[key].uk || []).join('\n'), en: (obj[key].en || []).join('\n') };
  const box = h('div', { class: 'row2' });
  ['uk', 'en'].forEach(l => {
    const ta = h('textarea', { value: wrap[l] });
    ta.addEventListener('input', () => { obj[key][l] = ta.value.split('\n').map(s => s.trim()).filter(Boolean); markDirty(); });
    box.append(h('div', { class: 'field' }, h('label', {}, h('span', {}, h('span', { class: 'lang' }, l === 'uk' ? 'UA' : 'EN'), label)), ta, h('div', { class: 'hint' }, hint)));
  });
  return box;
}
function toggle(label, obj, key, on) {
  const c = h('input', { type: 'checkbox', checked: !!obj[key] });
  c.addEventListener('change', () => { obj[key] = c.checked; markDirty(); if (on) on(); });
  return h('label', { class: 'toggle' }, c, label);
}
function showToggle(obj, rerender) {
  const c = h('input', { type: 'checkbox', checked: !obj.hidden });
  c.addEventListener('change', () => { obj.hidden = !c.checked; markDirty(); rerender && rerender(); });
  return h('label', { class: 'toggle' }, c, 'Показувати на сайті');
}
function select(label, obj, key, options, on) {
  const s = h('select', {}, options.map(([v, t]) => h('option', { value: v }, t)));
  s.value = obj[key] ?? ''; s.addEventListener('change', () => { obj[key] = s.value; markDirty(); on && on(); });
  return h('div', { class: 'field' }, h('label', {}, label), s);
}
function imagePicker(obj, key, folder, o = {}) {
  const img = h('img', { src: imgUrl(obj[key]) || null, alt: '', class: o.logo ? 'logo' : null });
  const info = h('div', {}, '');
  const webp = h('input', { type: 'checkbox', checked: true });
  const file = h('input', { type: 'file', accept: IMG_TYPES.join(',') });
  file.addEventListener('change', async () => {
    const f = file.files[0]; if (!f) return;
    try {
      const r = await addImage(f, folder, { webp: webp.checked, logo: o.logo });
      obj[key] = r.key; img.src = imgUrl(r.key);
      info.textContent = `${r.w}×${r.h}, ${r.ext.toUpperCase()}, ${fmtSize(r.blob.size)}` + (o.orient ? (r.h > r.w * 0.83 ? '. Фото вертикальне: на сторінці новини стане поруч із текстом.' : '. Фото горизонтальне: на сторінці новини стане під заголовком.') : '');
      markDirty(); o.on && o.on();
    } catch (e) { toast(e.message, 'bad'); }
    file.value = '';
  });
  return h('div', { class: 'field' }, h('label', {}, o.label || 'Зображення'),
    h('div', { class: 'imgpick' }, img, h('div', { class: 'meta' }, file,
      h('label', { class: 'toggle' }, webp, 'Перетворити у WebP'),
      h('span', {}, o.logo
        ? 'Логотип автоматично зменшується до 600 px за довшою стороною, на сайті він підлаштовується під розмір інших логотипів. Краще PNG або WebP з прозорим тлом.'
        : 'WebP важить у 2–4 рази менше за JPG при тій самій якості, тож сторінка відкривається швидше, особливо з телефона. Великі фото зменшуються до 2400 px, цього вистачає для будь-якого екрана. Без галочки фото завантажиться як є.'),
      info)));
}
function moveButtons(arr, i, rerender) {
  return h('span', { class: 'actions' },
    h('button', { class: 'iconbtn', title: 'Вище', 'aria-label': 'Вище', onclick: e => { e.stopPropagation(); if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; markDirty(); rerender(); } } }, '↑'),
    h('button', { class: 'iconbtn', title: 'Нижче', 'aria-label': 'Нижче', onclick: e => { e.stopPropagation(); if (i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; markDirty(); rerender(); } } }, '↓'));
}
const openSet = new Set();
function card(id, head, body, off) {
  const isOpen = openSet.has(id);
  const b = h('div', { class: 'item-body' + (isOpen ? '' : ' hidden') });
  const el = h('div', { class: 'item' + (off ? ' off' : '') }, h('div', { class: 'item-head', onclick: () => {
    const o = b.classList.toggle('hidden'); if (o) openSet.delete(id); else { openSet.add(id); if (!b.firstChild) b.append(...[].concat(body())); }
  } }, head), b);
  if (isOpen) b.append(...[].concat(body()));
  return el;
}
const head = (thumb, title, sub, item, extra, logo) => [
  thumb !== undefined ? h('img', { class: 'thumb' + (logo ? ' logo' : ''), src: imgUrl(thumb) || null, alt: '' }) : null,
  h('div', { class: 't' }, h('b', {}, title || 'Без назви'), h('span', {}, sub || '')),
  item && item.hidden ? h('span', { class: 'badge hid' }, 'Приховано') : null, extra || null];

/* ---------- розділи ---------- */
const VIEWS = {
  home: ['Головна: Моменти', renderGallery],
  facts: ['Головна: цифри', renderFacts],
  partners: ['Партнери і донори', renderPartners],
  news: ['Новини', renderNews],
  people: ['Люди', renderPeople],
  support: ['Підтримати', renderSupport],
  contacts: ['Контакти і підвал', renderContacts],
  reports: ['Звітність', renderReports],
  texts: ['Тексти про організацію', renderTexts],
};

function renderGallery(main) {
  const re = () => renderView();
  main.append(h('h1', {}, 'Моменти'), h('p', { class: 'lead' }, 'Стрічка фото «Як це виглядає насправді» на головній. Порядок тут такий самий, як на сайті. Щоб прибрати картку, вимкніть «Показувати на сайті»: вона збережеться тут, і її можна повернути.'));
  const newsOpts = [['', 'Без посилання'], ...data.news.map(n => ['novyny/' + n.slug + '.html', (n.date || '') + '  ' + (n.title.uk || '').slice(0, 70)])];
  main.append(h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { data.gallery.unshift({ img: '', title: U(), date: iso(), href: '', hidden: false }); openSet.add('g0'); markDirty(); re(); } }, '+ Додати фото')));
  const list = h('div', { class: 'list' });
  data.gallery.forEach((g, i) => list.append(card('g' + i, head(g.img, g.title.uk, g.date, g, moveButtons(data.gallery, i, re)), () => [
    imagePicker(g, 'img', 'gallery', { on: re }),
    bi('Підпис', g, 'title', { max: 110, hint: 'Коротко, до 110 символів' }),
    h('div', { class: 'row2' }, text('Дата', g, 'date', { type: 'date' }),
      select('Куди веде фото', { v: newsOpts.some(o => o[0] === g.href) ? g.href : '' }, 'v', newsOpts, null)),
    text('Або власне посилання', g, 'href', { type: 'url', ph: 'https://…', check: okUrl, hint: 'Новину можна обрати вище, тоді це поле заповниться саме' }),
    showToggle(g, re)
  ], g.hidden)));
  // привʼязка селекта до поля посилання
  list.addEventListener('change', e => { if (e.target.tagName === 'SELECT') { const body = e.target.closest('.item-body'); const inp = body.querySelector('input[type=url]'); inp.value = e.target.value; inp.dispatchEvent(new Event('input')); } });
  main.append(list);
}

function renderFacts(main) {
  const re = () => renderView();
  const srcOpts = [['', 'Без посилання'], ...data.news.map(n => ['news/' + n.slug, 'Новина: ' + (n.title.uk || '').slice(0, 60)]), ...(data.raw.DIRECTIONS || []).map(d => ['directions/' + d.slug, 'Напрям: ' + d.title])];
  main.append(h('h1', {}, 'Що вже зроблено'), h('p', { class: 'lead' }, 'Цифри на головній. Число набігає від нуля, коли блок зʼявляється на екрані. Найкраще виглядають 3–4 цифри.'),
    h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { data.facts.push({ n: 0, suf: U('+', '+'), text: U(), src: '', hidden: false }); openSet.add('f' + (data.facts.length - 1)); markDirty(); re(); } }, '+ Додати цифру')));
  const list = h('div', { class: 'list' });
  data.facts.forEach((f, i) => list.append(card('f' + i, head(undefined, (f.n ?? '') + (f.suf.uk || '') + '  ' + (f.text.uk || ''), '', f, moveButtons(data.facts, i, re)), () => [
    h('div', { class: 'row2' }, text('Число', f, 'n', { type: 'number', hint: 'Тільки цифри, наприклад 160' }), bi('Після числа', f, 'suf', { hint: 'Наприклад «+» або «-й»' })),
    bi('Підпис', f, 'text', { max: 90 }),
    select('Джерело (посилання під цифрою)', f, 'src', srcOpts),
    showToggle(f, re)
  ], f.hidden)));
  main.append(list);
}

function renderPartners(main) {
  const re = () => renderView();
  main.append(h('h1', {}, 'Партнери і донори'), h('p', { class: 'lead' }, 'Сітка логотипів на головній. Логотип будь-якого розміру підлаштується під решту. Якщо останній логотип лишається в рядку сам, він займе весь рядок.'),
    h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { data.partners.push({ name: U(), url: '', img: '', hidden: false }); openSet.add('p' + (data.partners.length - 1)); markDirty(); re(); } }, '+ Додати партнера')));
  const list = h('div', { class: 'list' });
  data.partners.forEach((p, i) => list.append(card('p' + i, head(p.img, p.name.uk, p.url, p, moveButtons(data.partners, i, re), true), () => [
    imagePicker(p, 'img', 'partners', { logo: true, label: 'Логотип', on: re }),
    bi('Назва під логотипом', p, 'name', { max: 60 }),
    text('Сайт партнера', p, 'url', { type: 'url', ph: 'https://…', check: okUrl }),
    showToggle(p, re)
  ], p.hidden)));
  main.append(list);
}

const BODY_HELP = 'Абзаци розділяйте порожнім рядком.\nСписок: рядки, що починаються з «- ». Перший рядок із двокрапкою стане заголовком списку.\nЦитата: рядки з «> », автор у рядку з «~ ».\n\nПриклад:\nВимоги до кандидатів:\n- посвідчення учасника бойових дій\n- закордонний паспорт\n\n> Ми хочемо, щоб голос ветеранів почули\n~ Олександр Швачка, президент';
function bodyToText(b) {
  return (b || []).map(x => typeof x === 'string' ? x : x.items ? (x.list ? x.list + ':\n' : '') + x.items.map(i => '- ' + i).join('\n') : x.quote ? '> ' + x.quote + (x.who ? '\n~ ' + x.who : '') : '').join('\n\n');
}
function textToBody(t) {
  return t.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    const ls = b.split('\n').map(s => s.trim()).filter(Boolean);
    if (ls.some(l => l.startsWith('- '))) {
      const title = !ls[0].startsWith('- ') ? ls[0].replace(/:$/, '') : '';
      return { list: title, items: ls.filter(l => l.startsWith('- ')).map(l => l.slice(2).trim()) };
    }
    if (ls[0].startsWith('> ')) return { quote: ls.filter(l => l.startsWith('> ')).map(l => l.slice(2)).join(' '), who: (ls.find(l => l.startsWith('~ ')) || '').slice(2) };
    return ls.join(' ');
  });
}
function renderNews(main) {
  const re = () => renderView();
  const cats = data.cats.uk;
  let q = '';
  const search = h('input', { type: 'text', placeholder: 'Пошук за заголовком' });
  main.append(h('h1', {}, 'Новини'), h('p', { class: 'lead' }, 'Нова новина зʼявляється на головній і в списку новин, з власною сторінкою українською та англійською. Вертикальне фото на сторінці новини стає поруч із текстом, горизонтальне під заголовком: це визначається автоматично.'),
    h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => {
      data.news.unshift({ slug: '', cats: ['general'], date: iso(), img: '', title: U(), lead: U(), body: U([], []), hidden: true, _new: true });
      openSet.add('n0'); markDirty(); re();
    } }, '+ Нова новина'), search));
  const list = h('div', { class: 'list' });
  const draw = () => {
    clear(list);
    data.news.forEach((n, i) => {
      if (q && !(n.title.uk + ' ' + n.title.en).toLowerCase().includes(q)) return;
      list.append(card('n' + i, head(n.img, n.title.uk, (n.date || '') + '  ' + (n.cats || []).map(c => cats[c]).join(', '), n), () => {
        const bt = { uk: bodyToText(n.body.uk), en: bodyToText(n.body.en) };
        const bodyBox = h('div', { class: 'row2' });
        ['uk', 'en'].forEach(l => {
          const ta = h('textarea', { class: 'tall', value: bt[l] });
          ta.addEventListener('input', () => { n.body[l] = textToBody(ta.value); markDirty(); });
          bodyBox.append(h('div', { class: 'field' }, h('label', {}, h('span', {}, h('span', { class: 'lang' }, l === 'uk' ? 'UA' : 'EN'), 'Текст новини')), ta));
        });
        const catBox = h('div', { class: 'actions' }, Object.entries(cats).map(([k, v]) => {
          const c = h('input', { type: 'checkbox', checked: (n.cats || []).includes(k) });
          c.addEventListener('change', () => { n.cats = Object.keys(cats).filter(kk => kk === k ? c.checked : (n.cats || []).includes(kk)); markDirty(); });
          return h('label', { class: 'toggle' }, c, v);
        }));
        const inGallery = data.gallery.some(g => g.href === 'novyny/' + n.slug + '.html');
        return [
          n._new ? h('div', { class: 'note' }, 'Нова новина спершу прихована. Заповніть поля, увімкніть «Показувати на сайті» і натисніть «Зберегти на сайті».') : null,
          bi('Заголовок', n, 'title', { max: 90, hard: 140, hint: 'До 90 символів, так він повністю влазить у картку', on: () => { if (n._new) n.slug = slugify(n.title.uk); } }),
          h('div', { class: 'row2' }, text('Дата', n, 'date', { type: 'date' }), h('div', { class: 'field' }, h('label', {}, 'Категорії'), catBox)),
          imagePicker(n, 'img', 'news', { orient: true, on: re }),
          bi('Лід, коротко про головне', n, 'lead', { area: true, max: 220 }),
          bodyBox, h('pre', { class: 'help' }, BODY_HELP),
          h('div', { class: 'actions' }, showToggle(n, re),
            n.slug ? h('a', { class: 'btn ghost small', href: SITE_ROOT + 'novyny/' + n.slug + '.html', target: '_blank', rel: 'noopener' }, 'Відкрити на сайті') : null,
            !inGallery && n.img ? h('button', { class: 'btn small', onclick: () => { data.gallery.unshift({ img: n.img, title: U(n.title.uk, n.title.en), date: n.date, href: 'novyny/' + n.slug + '.html', hidden: false }); markDirty(); toast('Додано в «Моменти» на головній'); re(); } }, 'Додати в «Моменти»') : null)
        ];
      }, n.hidden));
    });
  };
  search.addEventListener('input', () => { q = search.value.toLowerCase().trim(); draw(); });
  draw(); main.append(list);
}

let peopleTab = 0;
function renderPeople(main) {
  const re = () => renderView();
  main.append(h('h1', {}, 'Люди'), h('p', { class: 'lead' }, 'Сторінка «Про нас», розбита на групи. Двоє людей з позначкою «На головній» показуються темними картками на головній сторінці.'));
  const tabs = h('div', { class: 'toolbar' }, data.people.map((g, i) => h('button', { class: 'btn' + (i === peopleTab ? ' primary' : ' ghost'), onclick: () => { peopleTab = i; re(); } }, g.group.uk + ' (' + g.items.length + ')')));
  main.append(tabs);
  const g = data.people[peopleTab];
  main.append(h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { g.items.push({ name: U(), role: U(), about: U([], []), img: '', hidden: false, home: false }); openSet.add('pp' + peopleTab + '-' + (g.items.length - 1)); markDirty(); re(); } }, '+ Додати людину'), bi('Назва групи', g, 'group')));
  const list = h('div', { class: 'list' });
  g.items.forEach((p, i) => list.append(card('pp' + peopleTab + '-' + i, head(p.img, p.name.uk, p.role.uk + (p.home ? '  На головній' : ''), p, moveButtons(g.items, i, re)), () => [
    imagePicker(p, 'img', 'people', { label: 'Фото', on: re }),
    bi('Імʼя та прізвище', p, 'name', { max: 40 }),
    bi('Посада', p, 'role', { max: 60 }),
    linesBi('Коротко про людину', p, 'about', 'Кожен факт з нового рядка'),
    h('div', { class: 'actions' }, showToggle(p, re), toggle('На головній сторінці', p, 'home', re))
  ], p.hidden)));
  main.append(list);
}

function renderSupport(main) {
  const re = () => renderView();
  main.append(h('h1', {}, 'Підтримати'), h('p', { class: 'lead' }, 'Реквізити обох організацій і картки онлайн-оплати поруч з ними. Картку можна додати, змінити посилання, колір або сховати. Пошта для партнерств змінюється в розділі «Контакти і підвал».'));
  data.orgs.forEach((o, oi) => {
    main.append(h('h2', { class: 'sec' }, o.name.uk));
    main.append(h('div', { class: 'list' }, card('o' + oi, head(undefined, 'Реквізити', o.iban), () => [
      bi('Повна назва', o, 'name'), bi('Коротка назва на вкладці', o, 'short'),
      h('div', { class: 'row2' },
        text('IBAN', o, 'iban', { check: v => /^UA\d{2}[\d ]{20,40}$/.test(v.replace(/\s+/g, ' ').trim()), hint: 'Формат UA00 0000 …' }),
        text('Код ЄДРПОУ', o, 'edrpou', { check: v => /^\d{8,10}$/.test(v) }))
    ])));
    main.append(h('div', { class: 'toolbar mt12' }, h('button', { class: 'btn', onclick: () => { o.pay_cards.push({ title: U('Онлайн-переказ карткою', 'Online card payment'), text: U(), btn: U('Перейти до оплати', 'Go to payment'), link: '', color: 'blue', hidden: false }); openSet.add('pc' + oi + '-' + (o.pay_cards.length - 1)); markDirty(); re(); } }, '+ Додати картку оплати')));
    const list = h('div', { class: 'list' });
    o.pay_cards.forEach((c, ci) => list.append(card('pc' + oi + '-' + ci, head(undefined, c.title.uk, (c.color === 'blue' ? 'Синя' : 'Темна') + '  ' + c.link, c, moveButtons(o.pay_cards, ci, re)), () => [
      bi('Заголовок', c, 'title', { max: 40 }), bi('Текст', c, 'text', { area: true, max: 200 }), bi('Напис на кнопці', c, 'btn', { max: 30 }),
      h('div', { class: 'row2' }, text('Посилання кнопки', c, 'link', { type: 'url', ph: 'https://…', check: okUrl }), select('Колір картки', c, 'color', [['ink', 'Темна'], ['blue', 'Синя']], re)),
      showToggle(c, re)
    ], c.hidden)));
    main.append(list);
  });
  main.append(h('h2', { class: 'sec' }, 'Банк для валютних переказів'));
  const b = data.bank;
  main.append(h('div', { class: 'list' }, card('bank', head(undefined, b.name, 'SWIFT ' + b.swift), () => [
    h('div', { class: 'row2' }, text('Банк', b, 'name'), text('SWIFT', b, 'swift')), text('Адреса банку', b, 'addr'), text('Банк і адреса англійською', b, 'en'),
    ...Object.entries(data.corr).map(([cur, c]) => h('div', { class: 'field' }, h('label', {}, 'Банк-кореспондент, ' + cur),
      h('div', { class: 'row2' }, text('Назва і адреса', c, 'uk', { lang: 'UA' }), text('Назва і адреса', c, 'en', { lang: 'EN' })), text('SWIFT', c, 'swift')))
  ])));
}

function renderContacts(main) {
  const c = data.contacts;
  main.append(h('h1', {}, 'Контакти і підвал'), h('p', { class: 'lead' }, 'Ці дані показуються в підвалі кожної сторінки, на сторінках «Контакти» і «Підтримати» та в меню на телефоні.'));
  main.append(h('div', { class: 'list' }, h('div', { class: 'item' }, h('div', { class: 'item-body flat' },
    h('div', { class: 'row2' }, text('Пошта для загальних запитів', c, 'general', { type: 'email', check: okEmail }), text('Пошта для партнерств', c, 'partnership', { type: 'email', check: okEmail })),
    h('div', { class: 'row2' }, text('Пошта для медіа', c, 'media', { type: 'email', check: okEmail }),
      text('Телефон', c, 'phone', { check: v => /^\+?[\d ()-]{9,20}$/.test(v), hint: 'Як показувати, наприклад +38 098 265 90 51', on: () => { c.tel = '+' + c.phone.replace(/\D/g, ''); } })),
    bi('Юридична адреса', c, 'address'),
    h('div', { class: 'row2' }, text('Facebook', c, 'facebook', { type: 'url', check: okUrl }), text('Instagram', c, 'instagram', { type: 'url', check: okUrl })),
    h('div', { class: 'row2' }, text('LinkedIn', c, 'linkedin', { type: 'url', check: okUrl }), text('Відео на YouTube (головна)', c, 'youtube', { type: 'url', check: okUrl })),
    text('Роки в підвалі', data.footer, 'years', { hint: 'Наприклад 2024–2027. Між роками коротке тире', ph: '2024–2027' })
  ))));
}

function renderReports(main) {
  const re = () => renderView();
  main.append(h('h1', {}, 'Звітність'), h('p', { class: 'lead' }, 'Кожен звіт стає карткою з роком, назвою і кнопками. PDF відкривається просто в браузері, тому для звітів краще PDF. Word і Excel відвідувач завантажить файлом.'),
    h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { data.reports.unshift({ title: U(), desc: U(), year: String(new Date().getFullYear()), file: '', size: '', hidden: false }); openSet.add('r0'); markDirty(); re(); } }, '+ Додати звіт')));
  const list = h('div', { class: 'list' });
  data.reports.forEach((r, i) => list.append(card('r' + i, head(undefined, r.title.uk, r.year + '  ' + (r.file ? r.file.split('.').pop().toUpperCase() + ' ' + r.size : 'файл не додано'), r, moveButtons(data.reports, i, re)), () => {
    const inp = h('input', { type: 'file', accept: '.pdf,.docx,.doc,.xlsx,.xls' });
    const info = h('div', { class: 'hint' }, r.file ? 'Файл: ' + r.file : 'Файл ще не додано');
    inp.addEventListener('change', () => {
      const f = inp.files[0]; if (!f) return;
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      if (!['pdf', 'docx', 'doc', 'xlsx', 'xls'].includes(ext)) { toast('Підходять PDF, Word або Excel.', 'bad'); return; }
      if (f.size > 40 * 1024 * 1024) { toast('Файл більший за 40 МБ.', 'bad'); return; }
      const path = `files/reports/${slugify((r.year || '') + '-' + (r.title.uk || f.name.replace(/\.[^.]+$/, '')))}-${rid()}.${ext}`;
      pending.set(path, { blob: f }); r.file = path; r.size = fmtSize(f.size);
      info.textContent = 'Файл: ' + f.name + ', ' + r.size; markDirty();
    });
    return [bi('Назва звіту', r, 'title', { max: 80 }), bi('Коротко, що всередині', r, 'desc', { area: true, max: 200 }),
      text('Рік', r, 'year', { check: v => /^\d{4}(–\d{4})?$/.test(v) }),
      h('div', { class: 'field' }, h('label', {}, 'Файл'), inp, info), showToggle(r, re)];
  }, r.hidden)));
  main.append(list);
}

function renderTexts(main) {
  const t = data.texts;
  main.append(h('h1', {}, 'Тексти про організацію'), h('p', { class: 'lead' }, 'Гасло і тексти з головної та сторінки «Про нас».'),
    h('div', { class: 'item' }, h('div', { class: 'item-body flat' },
      bi('Гасло', t, 'slogan', { max: 40 }), bi('Хто ми (головна і «Про нас»)', t, 'about_lead', { area: true }),
      bi('Місія', t, 'mission', { area: true }), bi('Наш вплив', t, 'impact', { area: true }))));
}

/* ---------- перевірка перед збереженням ---------- */
function validateAll() {
  const e = [];
  const req = (v, m) => { if (!String(v ?? '').trim()) e.push(m); };
  data.news.forEach(n => {
    if (n.hidden && n._new) return;
    req(n.title.uk, 'новина без заголовка'); req(n.img, 'новина «' + (n.title.uk || '').slice(0, 30) + '» без фото');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date || '')) e.push('у новини неправильна дата');
    if (!n.slug) n.slug = slugify(n.title.uk);
  });
  const slugs = new Set(); data.news.forEach(n => { if (slugs.has(n.slug)) n.slug += '-' + rid(); slugs.add(n.slug); delete n._new; });
  data.gallery.forEach(g => { if (!g.hidden) { req(g.img, 'у «Моментах» картка без фото'); if (!okUrl(g.href)) e.push('неправильне посилання в «Моментах»'); } });
  data.partners.forEach(p => { if (!p.hidden) { req(p.img, 'партнер без логотипа'); req(p.name.uk, 'партнер без назви'); if (!okUrl(p.url)) e.push('неправильне посилання партнера'); } });
  data.facts.forEach(f => { if (!f.hidden && (f.n === '' || isNaN(f.n))) e.push('цифра без числа'); });
  data.people.forEach(g => g.items.forEach(p => { if (!p.hidden) req(p.name.uk, 'людина без імені'); }));
  data.orgs.forEach(o => o.pay_cards.forEach(c => { if (!c.hidden && (!c.link || !okUrl(c.link))) e.push('картка оплати без правильного посилання'); }));
  data.reports.forEach(r => { if (!r.hidden) { req(r.file, 'звіт без файлу'); req(r.title.uk, 'звіт без назви'); } });
  const c = data.contacts;
  ['general', 'partnership', 'media'].forEach(k => { if (!okEmail(c[k] || '')) e.push('неправильна пошта'); });
  ['facebook', 'instagram', 'linkedin', 'youtube'].forEach(k => { if (!okUrl(c[k])) e.push('неправильне посилання ' + k); });
  return [...new Set(e)];
}

/* ---------- каркас ---------- */
function renderView() {
  const main = document.getElementById('main'); if (!main) return;
  const y = window.scrollY; clear(main); VIEWS[view][1](main);
  document.querySelectorAll('.side button[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  window.scrollTo(0, y); markDirty();
}
function renderShell() {
  clear($app);
  const side = h('nav', { class: 'side', 'aria-label': 'Розділи' },
    h('small', {}, 'Головна'), ...['home', 'facts', 'partners'].map(v => h('button', { 'data-v': v, onclick: () => { view = v; window.scrollTo(0, 0); renderView(); } }, VIEWS[v][0].replace('Головна: ', ''))),
    h('small', {}, 'Сторінки'), ...['news', 'people', 'support', 'reports'].map(v => h('button', { 'data-v': v, onclick: () => { view = v; window.scrollTo(0, 0); renderView(); } }, VIEWS[v][0])),
    h('small', {}, 'Загальне'), ...['contacts', 'texts'].map(v => h('button', { 'data-v': v, onclick: () => { view = v; window.scrollTo(0, 0); renderView(); } }, VIEWS[v][0])));
  $app.append(
    h('header', { class: 'top' }, h('span', { class: 'brand' }, h('i'), 'Альянс Ветеранів'),
      h('span', { id: 'dirty', class: 'dirty' }, ''),
      h('a', { class: 'btn ghost small', href: SITE_ROOT + 'index.html', target: '_blank', rel: 'noopener' }, 'Сайт'),
      h('button', { id: 'pub', class: 'btn primary', onclick: publish }, 'Зберегти на сайті'),
      h('button', { class: 'btn ghost small', onclick: () => { if ((JSON.stringify(data) === original && !pending.size) || confirm('Є незбережені зміни. Вийти без збереження?')) logout(); } }, 'Вийти')),
    h('div', { class: 'shell' }, side, h('main', { id: 'main', class: 'main' })));
  renderView();
}
async function start() {
  clear($app); $app.append(h('div', { class: 'login' }, h('p', {}, 'Завантажую дані сайту…')));
  try { await load(); renderShell(); }
  catch (e) { if (e.message !== '401') logout('Не вдалося завантажити дані: ' + e.message); }
}
if (token) start(); else renderLogin();
})();
