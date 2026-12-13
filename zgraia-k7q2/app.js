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
let deletes = new Set();
// панель сама дописує порожні поля в старі записи; «незбережені зміни» показуємо лише після дій людини
let touched = false;
['input', 'change'].forEach(t => document.addEventListener(t, e => { if (e.target.closest && e.target.closest('#main')) touched = true; }, true));
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#main button, .modal button.danger, .datepop button')) touched = true; }, true); // шляхи файлів, які прибрати з репозиторію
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
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const SVGNS = 'http://www.w3.org/2000/svg';
function svg(paths, cls) {
  const el = document.createElementNS(SVGNS, 'svg');
  [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.75'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['class', cls || 'ico']].forEach(([k, v]) => el.setAttribute(k, v));
  paths.forEach(d => { const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); el.append(p); });
  return el;
}
const ICON = {
  trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12', 'M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2'],
  up: ['M12 19V5', 'M6 11l6-6 6 6'], down: ['M12 5v14', 'M6 13l6 6 6-6'], file: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5']
};
const $app = document.getElementById('app');
// панель не можна вбудувати в чужу сторінку (захист від підміни кліків)
if (window.top !== window.self) { document.documentElement.textContent = ''; throw new Error('framed'); }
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
    for (const path of deletes) if (!pending.has(path)) tree.push({ path, mode: '100644', type: 'blob', sha: null });
    const json = JSON.stringify(data, null, 1) + '\n';
    const jb = await gh(`/repos/${REPO}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: utf8b64(json), encoding: 'base64' }) });
    tree.push({ path: CONTENT, mode: '100644', type: 'blob', sha: jb.sha });
    const t = await gh(`/repos/${REPO}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: head.tree.sha, tree }) });
    const c = await gh(`/repos/${REPO}/git/commits`, { method: 'POST', body: JSON.stringify({ message: 'Панель: оновлено вміст сайту', tree: t.sha, parents: [head.sha] }) });
    await gh(`/repos/${REPO}/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
    const after = await gh(`/repos/${REPO}/contents/${CONTENT}?ref=${c.sha}`);
    loadedSha = after.sha; original = JSON.stringify(data); pending.clear(); deletes.clear(); touched = false; markDirty();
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
    if (/^gh[pousr]_/.test(v)) { err.textContent = 'Цей токен класичний і відкриває всі репозиторії акаунта. Потрібен fine-grained токен (починається з github_pat_) лише для цього сайту.'; return; }
    if (!/^github_pat_[A-Za-z0-9_]{20,255}$/.test(v)) { err.textContent = 'Це не схоже на токен GitHub.'; return; }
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
    h('div', { class: 'field' }, inp), h('div', { class: 'actions mt12' }, h('button', { class: 'btn primary', onclick: go }, 'Увійти')), err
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
  const n = (touched && JSON.stringify(data) !== original ? 1 : 0) + pending.size + deletes.size;
  const d = document.getElementById('dirty');
  if (d) { d.textContent = n ? 'Є незбережені зміни' : 'Усе збережено'; d.classList.toggle('on', !!n); }
}
window.addEventListener('beforeunload', e => { if (data && ((touched && JSON.stringify(data) !== original) || pending.size || deletes.size)) { e.preventDefault(); e.returnValue = ''; } });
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
/* перевірка, що файл справді PDF / Word / Excel, а не перейменований інший файл */
const DOC_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx'];
async function checkDoc(f, maxMb) {
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (!DOC_EXT.includes(ext)) throw new Error('Підходять PDF, Word (doc, docx) або Excel (xls, xlsx).');
  if (f.size > maxMb * 1024 * 1024) throw new Error('Файл більший за ' + maxMb + ' МБ.');
  if (f.size < 64) throw new Error('Файл порожній або пошкоджений.');
  const b = new Uint8Array(await f.slice(0, 8).arrayBuffer());
  const hex = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  const ok = ext === 'pdf' ? hex.startsWith('25504446') : (ext === 'docx' || ext === 'xlsx') ? hex.startsWith('504b0304') : hex.startsWith('d0cf11e0a1b11ae1');
  if (!ok) throw new Error('Вміст файлу не схожий на ' + ext.toUpperCase() + '. Збережіть його ще раз у потрібному форматі.');
  return ext;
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
  const txt = h('span', { class: 'vis-t' });
  const box = h('div', { class: 'visbar' }, h('label', { class: 'toggle' }, c, h('b', {}, 'Показувати на сайті')), txt);
  const draw = () => {
    box.classList.toggle('off', !!obj.hidden);
    txt.textContent = obj.hidden
      ? 'Зараз приховано: після збереження цього не буде на сайті. Поставте галочку, щоб показати.'
      : 'Після натискання «Зберегти на сайті» це зʼявиться на сайті. Щоб тимчасово сховати, зніміть галочку.';
  };
  c.addEventListener('change', () => { obj.hidden = !c.checked; draw(); markDirty(); rerender && rerender(); });
  draw();
  return box;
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
      const old = obj[key]; obj[key] = r.key; img.src = imgUrl(r.key); forgetImage(old);
      info.textContent = `${r.w}×${r.h}, ${r.ext.toUpperCase()}, ${fmtSize(r.blob.size)}` + (o.orient ? (r.h > r.w * 0.83 ? '. Фото вертикальне: на сторінці новини стане поруч із текстом.' : '. Фото горизонтальне: на сторінці новини стане під заголовком.') : '');
      markDirty(); o.on && o.on();
    } catch (e) { toast(e.message, 'bad'); }
    file.value = '';
  });
  const altBox = o.alt ? bi('Опис фото для незрячих', obj, key + '_alt', { max: 160, ph: 'Що на фото: хто, де, що відбувається', hint: 'На сайті не показується. Його читають пошукові системи й програми для незрячих, а ще він видний на місці фото, якщо те не завантажилось. Якщо порожньо, буде заголовок' }) : null;
  return h('div', { class: 'field' }, h('label', {}, o.label || 'Зображення'),
    h('div', { class: 'imgpick' }, img, h('div', { class: 'meta' }, file,
      h('label', { class: 'toggle' }, webp, 'Перетворити у WebP'),
      h('span', {}, o.logo
        ? 'Логотип автоматично зменшується до 600 px за довшою стороною, на сайті він підлаштовується під розмір інших логотипів. Краще PNG або WebP з прозорим тлом.'
        : 'WebP важить у 2–4 рази менше за JPG при тій самій якості, тож сторінка відкривається швидше, особливо з телефона. Великі фото зменшуються до 2400 px, цього вистачає для будь-якого екрана. Без галочки фото завантажиться як є.'),
      info)), altBox);
}
/* ---------- модальне підтвердження ---------- */
function ask(title, msg, okText, danger) {
  return new Promise(res => {
    const close = v => { bg.remove(); document.documentElement.classList.remove('locked'); document.removeEventListener('keydown', key); res(v); };
    const key = e => { if (e.key === 'Escape') close(false); };
    const ok = h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => close(true) }, okText);
    const bg = h('div', { class: 'modal-bg', onclick: e => { if (e.target === bg) close(false); } },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h2', {}, title), h('p', {}, msg),
        h('div', { class: 'actions end' }, h('button', { class: 'btn ghost', onclick: () => close(false) }, 'Скасувати'), ok)));
    document.addEventListener('keydown', key); document.documentElement.classList.add('locked'); document.body.append(bg); ok.focus();
  });
}
/* файли, на які більше ніщо не посилається, прибираються з репозиторію разом зі збереженням */
function forgetFile(path) {
  if (!path || !/^(img\/up|files\/reports|files\/news)\/[\w.\-/]+$/.test(path) || path.includes('..')) return;
  if (pending.has(path)) pending.delete(path); else deletes.add(path);
}
function forgetImage(key) {
  if (!key || !(data.img[key] || '').startsWith('@')) return;
  const json = JSON.stringify({ ...data, img: {} });
  if (json.includes('"' + key + '"')) return; // ще використовується в іншому місці
  forgetFile('img/' + data.img[key].slice(1)); delete data.img[key];
  if (previews.has(key)) { URL.revokeObjectURL(previews.get(key)); previews.delete(key); }
}
function itemName(it) {
  const pick = v => typeof v === 'string' ? v : v && (v.uk || v.en);
  const t = pick(it.title) || pick(it.name) || pick(it.label) || pick(it.group) || it.cur || (it.n !== undefined && (it.n + (pick(it.suf) || '') + ' ' + (pick(it.text) || ''))) || (it.type && (SOC_TYPES.find(x => x[0] === it.type) || [0, it.type])[1]) || '';
  return String(t).trim().slice(0, 90) || 'Без назви';
}
function delButton(arr, i, what, rerender, after, keepOpen) {
  return h('button', { class: 'iconbtn del', title: 'Видалити', 'aria-label': 'Видалити', onclick: async e => {
    e.stopPropagation();
    const ok = await ask('Видалити ' + what + '?', '«' + itemName(arr[i]) + '» зникне з сайту і з панелі після збереження. Якщо хочете лише тимчасово прибрати, вимкніть «Показувати на сайті».', 'Видалити', true);
    if (!ok) return;
    const [it] = arr.splice(i, 1); after && after(it);
    ['img'].forEach(k => it[k] && forgetImage(it[k]));
    if (!keepOpen) openSet.clear(); markDirty(); rerender();
  } }, svg(ICON.trash));
}
/* ---------- вибір дати ---------- */
const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const MGEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
function dateField(label, obj, key) {
  const fmt = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? `${+m[3]} ${MGEN[+m[2] - 1]} ${m[1]}` : 'Оберіть дату'; };
  const btn = h('button', { type: 'button', class: 'datebtn' }, h('span', { class: 'cal-ic', 'aria-hidden': 'true' }), h('span', {}, fmt(obj[key])));
  let pop = null;
  const close = () => { if (pop) { pop.remove(); pop = null; document.removeEventListener('pointerdown', outside, true); } };
  const outside = e => { if (pop && !pop.contains(e.target) && !btn.contains(e.target)) close(); };
  const open = () => {
    if (pop) return close();
    const cur = /^\d{4}-\d{2}-\d{2}$/.test(obj[key] || '') ? obj[key] : iso();
    let y = +cur.slice(0, 4), m = +cur.slice(5, 7) - 1;
    pop = h('div', { class: 'datepop' });
    const draw = () => {
      clear(pop);
      const grid = h('div', { class: 'dgrid' }, ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map(d => h('b', {}, d)));
      const first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
      for (let i = 0; i < first; i++) grid.append(h('span'));
      for (let d = 1; d <= days; d++) {
        const v = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        grid.append(h('button', { type: 'button', class: (v === obj[key] ? 'on ' : '') + (v === iso() ? 'today' : ''), onclick: () => { obj[key] = v; btn.lastChild.textContent = fmt(v); markDirty(); close(); } }, d));
      }
      pop.append(h('div', { class: 'dhead' },
        h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Попередній місяць', onclick: () => { if (--m < 0) { m = 11; y--; } draw(); } }, '‹'),
        h('span', {}, MONTHS[m] + ' ' + y),
        h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Наступний місяць', onclick: () => { if (++m > 11) { m = 0; y++; } draw(); } }, '›')),
        grid, h('div', { class: 'actions dfoot' }, h('button', { type: 'button', class: 'btn small ghost', onclick: () => { obj[key] = iso(); btn.lastChild.textContent = fmt(obj[key]); markDirty(); close(); } }, 'Сьогодні')));
    };
    draw(); btn.after(pop); document.addEventListener('pointerdown', outside, true);
  };
  btn.addEventListener('click', open);
  return h('div', { class: 'field datefield' }, h('label', {}, label), btn);
}
/* ---------- редактор тексту новини ---------- */
// формат у site.json: абзац = рядок з **жирним** і *курсивом*; {list, items, ordered}; {quote, who}
function inlineNodes(t) {
  const out = []; const re = /\*\*(.+?)\*\*|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/g; let last = 0, m;
  while ((m = re.exec(t))) { if (m.index > last) out.push(t.slice(last, m.index)); out.push(m[1] !== undefined ? h('strong', {}, m[1]) : h('em', {}, m[2])); last = re.lastIndex; }
  if (last < t.length) out.push(t.slice(last)); return out;
}
function inlineText(node) {
  let s = '';
  node.childNodes.forEach(c => {
    if (c.nodeType === 3) s += c.nodeValue;
    else if (c.nodeType === 1) {
      const tg = c.tagName; const inner = inlineText(c);
      if (tg === 'BR') s += ' ';
      else if ((tg === 'B' || tg === 'STRONG') && inner.trim()) s += '**' + inner.trim() + '** ';
      else if ((tg === 'I' || tg === 'EM') && inner.trim()) s += '*' + inner.trim() + '* ';
      else s += inner;
    }
  });
  return s.replace(/\s+/g, ' ').replace(/\*\* ([.,;:!?»)])/g, '**$1').replace(/\* ([.,;:!?»)])/g, '*$1');
}
function bodyToDom(body) {
  const nodes = (body || []).map(b => {
    if (typeof b === 'string') return h('p', {}, inlineNodes(b));
    if (b.items) {
      const l = h(b.ordered ? 'ol' : 'ul', {}, b.items.map(i => h('li', {}, inlineNodes(i))));
      return b.list ? [h('p', {}, h('strong', {}, b.list.replace(/:$/, '') + ':')), l] : l;
    }
    if (b.quote !== undefined) return h('blockquote', {}, h('p', {}, inlineNodes(b.quote)), h('p', { class: 'who' }, inlineNodes(b.who || '')));
    return null;
  }).flat().filter(Boolean);
  return nodes.length ? nodes : [h('p', {}, h('br'))];
}
function domToBody(ed) {
  const out = [];
  ed.childNodes.forEach(n => {
    if (n.nodeType === 3) { const t = n.nodeValue.trim(); if (t) out.push(t); return; }
    if (n.nodeType !== 1) return;
    if (n.tagName === 'UL' || n.tagName === 'OL') {
      const items = [...n.querySelectorAll('li')].map(li => inlineText(li).trim()).filter(Boolean);
      if (!items.length) return;
      const prev = out[out.length - 1], m = typeof prev === 'string' && /^\*\*([^*]+?):?\*\*:?$/.exec(prev.trim());
      if (m) out.pop();
      out.push({ list: m ? m[1] : '', items, ordered: n.tagName === 'OL' });
    } else if (n.tagName === 'BLOCKQUOTE') {
      const ps = [...n.children]; const whoEl = n.querySelector('.who');
      const q = ps.filter(p => p !== whoEl).map(inlineText).join(' ').trim();
      if (q) out.push({ quote: q, who: whoEl ? inlineText(whoEl).trim() : '' });
    } else { const t = inlineText(n).trim(); if (t) out.push(t); }
  });
  return out;
}
function editor(label, lang, obj) {
  const ed = h('div', { class: 'rte', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label + ' ' + lang, spellcheck: 'true', lang: lang === 'UA' ? 'uk' : 'en' });
  ed.append(...bodyToDom(obj.v));
  const sync = () => { obj.v = domToBody(ed); obj.on && obj.on(obj.v); markDirty(); };
  const block = () => { let n = getSelection().anchorNode; if (!n || !ed.contains(n)) return null; while (n && n.parentNode !== ed) n = n.parentNode; return n; };
  const textOf = b => b.tagName === 'UL' || b.tagName === 'OL' ? [...b.children].map(li => [...li.childNodes]) : b.tagName === 'BLOCKQUOTE' ? [[...b.children].flatMap(p => [...p.childNodes])] : [[...b.childNodes]];
  const place = el => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  const setBlock = kind => {
    ed.focus(); const b = block(); if (!b || b.nodeType !== 1) return;
    const parts = textOf(b); let nw;
    if (kind === 'p') { nw = parts.map(ch => h('p', {}, ch.length ? ch : h('br'))); }
    else if (kind === 'quote') { nw = [h('blockquote', {}, h('p', {}, parts.flat().length ? parts.flat() : h('br')), h('p', { class: 'who' }))]; }
    else { const tag = kind; if (b.tagName === tag.toUpperCase()) nw = parts.map(ch => h('p', {}, ch.length ? ch : h('br'))); else nw = [h(tag, {}, parts.map(ch => h('li', {}, ch.length ? ch : h('br'))))]; }
    b.replaceWith(...nw); place(nw[nw.length - 1].lastElementChild && kind === 'quote' ? nw[0].firstChild : nw[nw.length - 1]); sync();
  };
  const tb = (txt, title, fn, cls) => h('button', { type: 'button', class: 'tb ' + (cls || ''), title, 'aria-label': title, onmousedown: e => e.preventDefault(), onclick: fn }, txt);
  const bar = h('div', { class: 'rte-bar' },
    tb('B', 'Жирний (Ctrl+B)', () => { ed.focus(); document.execCommand('bold'); sync(); }, 'b'),
    tb('I', 'Курсив (Ctrl+I)', () => { ed.focus(); document.execCommand('italic'); sync(); }, 'i'),
    h('span', { class: 'sep' }),
    tb('Абзац', 'Звичайний абзац', () => setBlock('p')),
    tb('• Список', 'Маркований список', () => setBlock('ul')),
    tb('1. Список', 'Нумерований список', () => setBlock('ol')),
    tb('« Цитата', 'Цитата: перший рядок текст, другий автор', () => setBlock('quote')));
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, false); } catch (e) {}
  ed.addEventListener('input', () => {
    [...ed.childNodes].forEach(n => { if (n.nodeType === 3 && n.nodeValue.trim()) { const p = h('p'); n.replaceWith(p); p.append(n); place(p); } if (n.nodeType === 1 && n.tagName === 'DIV') { const p = h('p', {}, [...n.childNodes]); n.replaceWith(p); place(p); } });
    if (!ed.firstChild) ed.append(h('p', {}, h('br')));
    sync();
  });
  ed.addEventListener('paste', e => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t); });
  ed.addEventListener('drop', e => e.preventDefault());
  ed.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    const b = block(); if (!b || b.tagName !== 'BLOCKQUOTE') return;
    e.preventDefault();
    let n = getSelection().anchorNode; while (n && n.parentNode !== b) n = n.parentNode;
    let who = b.querySelector('.who');
    if (n && n !== who) { if (!who) { who = h('p', { class: 'who' }); b.append(who); } place(who); }
    else { const p = h('p', {}, h('br')); b.after(p); place(p); }
    sync();
  });
  ed.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['b', 'i', 'u'].includes(e.key.toLowerCase())) { e.preventDefault(); if (e.key.toLowerCase() !== 'u') { document.execCommand(e.key.toLowerCase() === 'b' ? 'bold' : 'italic'); sync(); } } });
  const cnt = h('em', {});
  const count = () => { const n = bodyLen(obj.v); cnt.textContent = n.toLocaleString('uk-UA') + ' / ' + BODY_MAX.toLocaleString('uk-UA'); cnt.classList.toggle('over', n > BODY_MAX); };
  ed.addEventListener('input', count); count();
  return h('div', { class: 'field' }, h('label', {}, h('span', {}, h('span', { class: 'lang' }, lang), label), cnt), h('div', { class: 'rte-wrap' }, bar, ed),
    h('div', { class: 'hint' }, 'До 15 000 знаків з пробілами, це приблизно 6 сторінок А4'));
}
const BODY_MAX = 15000;
const bodyLen = body => (body || []).reduce((n, b) => n + (typeof b === 'string' ? b.length : b.items ? (b.list || '').length + b.items.join('').length : (b.quote || '').length + (b.who || '').length), 0);
function moveButtons(arr, i, rerender) {
  return h('span', { class: 'actions' },
    h('button', { class: 'iconbtn', title: 'Вище', 'aria-label': 'Вище', onclick: e => { e.stopPropagation(); if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; markDirty(); rerender(); } } }, svg(ICON.up)),
    h('button', { class: 'iconbtn', title: 'Нижче', 'aria-label': 'Нижче', onclick: e => { e.stopPropagation(); if (i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; markDirty(); rerender(); } } }, svg(ICON.down)));
}
const openSet = new Set();
// перемикач «Показувати на сайті» завжди першим у картці, щоб його було видно одразу
function liftVis(b) { const v = [...b.querySelectorAll('.visbar')].find(x => x.closest('.item-body') === b); if (v) b.prepend(v); }
function card(id, head, body, off) {
  const isOpen = openSet.has(id);
  const b = h('div', { class: 'item-body' + (isOpen ? '' : ' hidden') });
  const el = h('div', { class: 'item' + (off ? ' off' : '') }, h('div', { class: 'item-head', onclick: () => {
    const o = b.classList.toggle('hidden'); if (o) openSet.delete(id); else { openSet.add(id); if (!b.firstChild) { b.append(...[].concat(body()).flat(Infinity).filter(x => x !== null && x !== undefined && x !== false)); liftVis(b); } }
  } }, head), b);
  if (isOpen) { b.append(...[].concat(body()).flat(Infinity).filter(x => x !== null && x !== undefined && x !== false)); liftVis(b); }
  return el;
}
const head = (thumb, title, sub, item, extra, logo) => [
  thumb !== undefined ? h('img', { class: 'thumb' + (logo ? ' logo' : ''), src: imgUrl(thumb) || null, alt: '' }) : null,
  h('div', { class: 't' }, h('b', {}, title || 'Без назви'), h('span', {}, sub || '')),
  item && item.hidden ? h('span', { class: 'badge hid' }, 'Приховано') : null, extra || null];

/* ---------- розділи ---------- */
const VIEWS = {
  home: ['Головна: Моменти', renderGallery],
  video: ['Головна: Відео', renderVideo],
  facts: ['Головна: Цифри', renderFacts],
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
  data.gallery.forEach((g, i) => list.append(card('g' + i, head(g.img, g.title.uk, g.date, g, [moveButtons(data.gallery, i, re), delButton(data.gallery, i, 'фото з «Моментів»', re)]), () => [
    imagePicker(g, 'img', 'gallery', { alt: true, on: re }),
    bi('Підпис', g, 'title', { max: 110, hint: 'Коротко, до 110 символів' }),
    h('div', { class: 'row2' }, dateField('Дата', g, 'date'),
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
    h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { data.facts.push({ n: 0, suf: U('', ''), text: U(), src: '', hidden: false }); openSet.add('f' + (data.facts.length - 1)); markDirty(); re(); } }, '+ Додати цифру')));
  const list = h('div', { class: 'list' });
  data.facts.forEach((f, i) => list.append(card('f' + i, head(undefined, (f.n ?? '') + (f.suf.uk || '') + '  ' + (f.text.uk || ''), '', f, [moveButtons(data.facts, i, re), delButton(data.facts, i, 'цифру', re)]), () => [
    text('Число', f, 'n', { type: 'number', hint: 'Тільки цифри, наприклад 160' }),
    bi('Після числа (необовʼязково)', f, 'suf', { max: 4, hint: 'Знак одразу після числа: 160 і «+» дадуть «160+», 1 і «-й» дадуть «1-й». Якщо нічого не треба, лишіть порожнім', hintEn: 'Англійською, наприклад «+» або «st». Можна лишити порожнім' }),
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
  data.partners.forEach((p, i) => list.append(card('p' + i, head(p.img, p.name.uk, p.url, p, [moveButtons(data.partners, i, re), delButton(data.partners, i, 'партнера', re)], true), () => [
    imagePicker(p, 'img', 'partners', { logo: true, label: 'Логотип', on: re }),
    bi('Назва під логотипом', p, 'name', { max: 60 }),
    text('Сайт партнера', p, 'url', { type: 'url', ph: 'https://…', check: okUrl }),
    showToggle(p, re)
  ], p.hidden)));
  main.append(list);
}

function renderNews(main) {
  const re = () => renderView();
  const cats = data.cats.uk;
  let q = '';
  const search = h('input', { type: 'text', placeholder: 'Пошук за заголовком' });
  main.append(h('h1', {}, 'Новини'), h('p', { class: 'lead' }, 'Нова новина зʼявляється на головній і в списку новин, з власною сторінкою українською та англійською. Вертикальне фото на сторінці новини стає поруч із текстом, горизонтальне під заголовком: це визначається автоматично.'),
    h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => {
      data.news.unshift({ slug: '', cats: ['general'], date: iso(), img: '', title: U(), lead: U(), body: U([], []), hidden: false, _new: true });
      openSet.add('n0'); markDirty(); re();
    } }, '+ Нова новина'), search));
  const list = h('div', { class: 'list' });
  const draw = () => {
    clear(list);
    data.news.forEach((n, i) => {
      if (q && !(n.title.uk + ' ' + n.title.en).toLowerCase().includes(q)) return;
      list.append(card('n' + i, head(n.img, n.title.uk, (n.date || '') + '  ' + (n.cats || []).map(c => cats[c]).join(', '), n, delButton(data.news, i, 'новину', re, it => { const before = data.gallery.length; data.gallery = data.gallery.filter(g => g.href !== 'novyny/' + it.slug + '.html'); if (data.gallery.length !== before) toast('Фото цієї новини прибрано й з «Моментів»'); })), () => {
        const bodyBox = h('div', { class: 'row2' },
          editor('Текст новини', 'UA', { v: n.body.uk, on: v => { n.body.uk = v; } }),
          editor('Текст новини', 'EN', { v: n.body.en, on: v => { n.body.en = v; } }));
        const catBox = h('div', { class: 'actions' }, Object.entries(cats).map(([k, v]) => {
          const c = h('input', { type: 'checkbox', checked: (n.cats || []).includes(k) });
          c.addEventListener('change', () => { n.cats = Object.keys(cats).filter(kk => kk === k ? c.checked : (n.cats || []).includes(kk)); markDirty(); });
          return h('label', { class: 'toggle' }, c, v);
        }));
        const inGallery = data.gallery.some(g => g.href === 'novyny/' + n.slug + '.html');
        const sec = (num, title, desc, ...kids) => h('section', { class: 'nsec' },
          h('div', { class: 'nsec-h' }, h('span', { class: 'num' }, num), h('div', {}, h('h3', {}, title), desc ? h('p', {}, desc) : null)),
          h('div', { class: 'nsec-b' }, kids));
        return [
          showToggle(n, re),
          h('div', { class: 'nbar' },
            h('button', { class: 'btn small primary', onclick: () => openPreview(n) }, 'Переглянути, як буде на сайті'),
            n.slug && !n._new ? h('a', { class: 'btn ghost small', href: SITE_ROOT + 'novyny/' + n.slug + '.html', target: '_blank', rel: 'noopener' }, 'Відкрити на сайті') : null,
            !inGallery && n.img ? h('button', { class: 'btn small', onclick: () => { data.gallery.unshift({ img: n.img, title: U(n.title.uk, n.title.en), date: n.date, href: 'novyny/' + n.slug + '.html', hidden: false }); markDirty(); toast('Додано в «Моменти» на головній'); re(); } }, 'Додати в «Моменти»') : null),
          sec('1', 'Основне', 'Заголовок, дата, рубрика і короткий лід для картки новини',
            bi('Заголовок', n, 'title', { max: 300, hard: 300, hint: 'До 300 символів. Найкраще читаються заголовки до 120 символів', on: () => { if (n._new) n.slug = slugify(n.title.uk); } }),
            h('div', { class: 'row2' }, dateField('Дата', n, 'date'), h('div', { class: 'field' }, h('label', {}, 'Категорії'), catBox)),
            bi('Лід, коротко про головне', n, 'lead', { area: true, max: 220 })),
          sec('2', 'Фото', 'Головне фото новини. Вертикальне стане поруч із текстом, горизонтальне під заголовком',
            imagePicker(n, 'img', 'news', { orient: true, alt: true, on: re, label: ' ' })),
          sec('3', 'Текст новини', 'Виділіть слова і натисніть B або I для жирного чи курсиву. «Список» і «Цитата» змінюють абзац, у якому стоїть курсор. Текст з Word вставляється без чужого оформлення',
            bodyBox),
          sec('4', 'Документи', 'Необовʼязково. PDF, Word або Excel до 10 МБ під текстом новини',
            docsBox(n, re)),
          sec('5', 'Пошук і соцмережі', 'Необовʼязково. Як новина виглядатиме в Google і при пересиланні посилання',
            seoBox(n))
        ];
      }, n.hidden));
    });
  };
  search.addEventListener('input', () => { q = search.value.toLowerCase().trim(); draw(); });
  draw(); main.append(list);
}

function seoBox(n) {
  n.seo_title = n.seo_title || U(); n.seo_desc = n.seo_desc || U();
  const snip = h('div', { class: 'snip' });
  const draw = () => {
    const t = (n.seo_title.uk || n.title.uk || 'Заголовок новини') + ' | Альянс Ветеранів';
    const lead = n.seo_desc.uk || n.lead.uk || (n.body.uk || []).find(b => typeof b === 'string') || '';
    snip.replaceChildren(h('small', {}, 'veterans-alliance.org › novyny'), h('b', {}, t.length > 62 ? t.slice(0, 60) + '…' : t), h('span', {}, lead.length > 160 ? lead.slice(0, 157).replace(/\*/g, '') + '…' : lead.replace(/\*/g, '')));
  };
  draw();
  const box = h('details', { class: 'seo' }, h('summary', {}, 'Заповнити заголовок і опис для пошуку'),
    h('p', { class: 'hint' }, 'Якщо поля порожні, беруться заголовок і лід новини.'),
    bi('Заголовок для пошуку', n, 'seo_title', { max: 60, on: draw, hint: 'До 60 символів, інакше Google обріже' }),
    bi('Опис для пошуку', n, 'seo_desc', { area: true, max: 160, on: draw, hint: '120–160 символів: про що новина і чим корисна' }),
    h('div', { class: 'field' }, h('label', {}, 'Як це виглядатиме в Google'), snip));
  return box;
}
/* ---------- попередній перегляд новини ---------- */
function openPreview(n) {
  let lang = 'uk', mobile = false;
  const frame = h('iframe', { src: 'preview.html?v=' + (document.querySelector('script[src^="app.js"]')?.src.split('v=')[1] || '0'), title: 'Попередній перегляд', referrerpolicy: 'no-referrer' });
  const send = () => {
    const news = JSON.parse(JSON.stringify(n));
    frame.contentWindow && frame.contentWindow.postMessage({ type: 'zg-preview', lang, news, img: n.img ? imgUrl(n.img) : '', cats: data.cats }, location.origin);
  };
  const onMsg = e => { if (e.origin === location.origin && e.source === frame.contentWindow && e.data && e.data.type === 'zg-preview-ready') send(); };
  window.addEventListener('message', onMsg);
  const seg = (items, cur, set) => { const w = h('div', { class: 'pvseg' }); const draw = () => w.replaceChildren(...items.map(([v, t]) => h('button', { class: v === cur() ? 'on' : '', onclick: () => { set(v); draw(); } }, t))); draw(); return w; };
  const wrap = h('div', { class: 'pvframe' }, frame);
  const close = () => { window.removeEventListener('message', onMsg); document.removeEventListener('keydown', key); document.documentElement.classList.remove('locked'); bg.remove(); };
  const key = e => { if (e.key === 'Escape') close(); };
  const bg = h('div', { class: 'pv-bg' }, h('div', { class: 'pv' },
    h('div', { class: 'pv-bar' }, h('b', {}, 'Попередній перегляд'),
      seg([['uk', 'Українська'], ['en', 'English']], () => lang, v => { lang = v; send(); }),
      seg([['d', 'Компʼютер'], ['m', 'Телефон']], () => mobile ? 'm' : 'd', v => { mobile = v === 'm'; wrap.classList.toggle('mobile', mobile); }),
      h('button', { class: 'btn ghost small', onclick: close }, 'Закрити')),
    wrap));
  document.addEventListener('keydown', key);
  document.documentElement.classList.add('locked');
  document.body.append(bg);
}
function docsBox(n, re) {
  n.docs = n.docs || [];
  const box = h('div', { class: 'field' });
  const inp = h('input', { type: 'file', accept: '.pdf,.doc,.docx,.xls,.xlsx' });
  inp.addEventListener('change', async () => {
    const f = inp.files[0]; inp.value = ''; if (!f) return;
    let ext; try { ext = await checkDoc(f, 10); } catch (e) { toast(e.message, 'bad'); return; }
    const base = f.name.replace(/\.[^.]+$/, '');
    const path = `files/news/${slugify(n.slug || n.title.uk || 'novyna').slice(0, 40).replace(/-+$/, '') + '-' + slugify(base).slice(0, 40).replace(/-+$/, '')}-${rid()}.${ext}`;
    pending.set(path, { blob: f });
    n.docs.push({ file: path, size: fmtSize(f.size), name: U(base.replace(/[_-]+/g, ' ').trim(), '') });
    openSet.add('nd-' + path); markDirty(); re();
  });
  const list = h('div', { class: 'list' });
  n.docs.forEach((d, i) => list.append(card('nd-' + d.file, [h('span', { class: 'docic' }, svg(ICON.file)), h('div', { class: 't' }, h('b', {}, d.name.uk || 'Без назви'), h('span', {}, d.file.split('.').pop().toUpperCase() + ', ' + d.size)),
    moveButtons(n.docs, i, re), delButton(n.docs, i, 'документ', re, it => forgetFile(it.file), true)], () => [bi('Назва документа', d, 'name', { max: 100, hint: 'Так документ буде підписаний під новиною' })])));
  box.append(list, h('div', { class: 'docadd' }, inp), h('div', { class: 'hint' }, 'PDF відкривається в браузері, Word і Excel завантажуються. Файли лежать у папці files/news'));
  return box;
}

let peopleTab = 0;
function renderPeople(main) {
  const re = () => renderView();
  if (peopleTab >= data.people.length) peopleTab = Math.max(0, data.people.length - 1);
  main.append(h('h1', {}, 'Люди'), h('p', { class: 'lead' }, 'Сторінка «Про нас» складається з категорій, наприклад «Наші ветерани» чи «Команда». Категорію можна додати, перейменувати, сховати або видалити. Люди з позначкою «На головній» показуються темними картками на головній сторінці.'));
  const tabs = h('div', { class: 'toolbar tabs' }, data.people.map((g, i) => h('button', { class: 'btn' + (i === peopleTab ? ' primary' : ' ghost') + (g.hidden ? ' off' : ''), onclick: () => { peopleTab = i; re(); } }, (g.group.uk || 'Без назви') + ' (' + g.items.length + ')')),
    h('button', { class: 'btn', onclick: () => { data.people.push({ group: U('Нова категорія', 'New category'), style: 'people', hidden: false, items: [] }); peopleTab = data.people.length - 1; openSet.add('grp' + peopleTab); markDirty(); re(); } }, '+ Нова категорія'));
  main.append(tabs);
  const g = data.people[peopleTab];
  if (!g) return;
  const addBtn = h('button', { class: 'btn primary', onclick: () => { g.items.push({ name: U(), role: U(), about: U([], []), img: '', hidden: false, home: false }); openSet.add('pp' + peopleTab + '-' + (g.items.length - 1)); markDirty(); re(); } }, '+ Додати людину');
  main.append(h('div', { class: 'sechead' }, h('h2', {}, g.group.uk || 'Без назви'), addBtn));
  const move = d => { const j = peopleTab + d; if (j < 0 || j >= data.people.length) return; [data.people[j], data.people[peopleTab]] = [data.people[peopleTab], data.people[j]]; peopleTab = j; markDirty(); re(); };
  const delGroup = async () => {
    const ok = await ask('Видалити категорію?', '«' + (g.group.uk || 'Без назви') + '» зникне зі сторінки «Про нас» разом з ' + g.items.length + ' ' + (g.items.length === 1 ? 'людиною' : 'людьми') + ' після збереження. Якщо хочете лише тимчасово прибрати, вимкніть «Показувати на сайті».', 'Видалити', true);
    if (!ok) return;
    const [it] = data.people.splice(peopleTab, 1); it.items.forEach(p => forgetImage(p.img)); peopleTab = Math.max(0, peopleTab - 1); openSet.clear(); markDirty(); re();
  };
  main.append(h('div', { class: 'list mb16' }, card('grp' + peopleTab, [h('div', { class: 't' }, h('b', {}, 'Налаштування категорії'), h('span', {}, 'Назва, вигляд карток, порядок на сторінці')),
    g.hidden ? h('span', { class: 'badge hid' }, 'Приховано') : null,
    h('span', { class: 'actions' },
      h('button', { class: 'iconbtn', title: 'Вище на сторінці', 'aria-label': 'Вище на сторінці', onclick: e => { e.stopPropagation(); move(-1); } }, svg(ICON.up)),
      h('button', { class: 'iconbtn', title: 'Нижче на сторінці', 'aria-label': 'Нижче на сторінці', onclick: e => { e.stopPropagation(); move(1); } }, svg(ICON.down)),
      h('button', { class: 'iconbtn del', title: 'Видалити категорію', 'aria-label': 'Видалити категорію', onclick: e => { e.stopPropagation(); delGroup(); } }, svg(ICON.trash)))], () => [
    bi('Назва категорії', g, 'group', { max: 50, on: () => { const h2 = main.querySelector('.sechead h2'); if (h2) h2.textContent = g.group.uk || 'Без назви'; } }),
    select('Вигляд карток', g, 'style', [['people', 'Компактні: фото, імʼя, посада'], ['vets', 'Великі темні: фото, імʼя, посада і факти про людину']]),
    showToggle(g, re)
  ], g.hidden)));
  const list = h('div', { class: 'list' });
  if (!g.items.length) list.append(h('div', { class: 'empty' }, 'У цій категорії ще нікого немає. Натисніть «+ Додати людину».'));
  g.items.forEach((p, i) => list.append(card('pp' + peopleTab + '-' + i, head(p.img, p.name.uk, p.role.uk + (p.home ? '  На головній' : ''), p, [moveButtons(g.items, i, re), delButton(g.items, i, 'людину', re)]), () => [
    imagePicker(p, 'img', 'people', { label: 'Фото', alt: true, on: re }),
    bi('Імʼя та прізвище', p, 'name', { max: 40 }),
    bi('Посада', p, 'role', { max: 60 }),
    linesBi('Коротко про людину', p, 'about', 'Кожен факт з нового рядка. Показується у великих темних картках'),
    h('div', { class: 'actions' }, showToggle(p, re), toggle('На головній сторінці', p, 'home', re))
  ], p.hidden)));
  main.append(list);
}

function renderSupport(main) {
  const re = () => renderView();
  main.append(h('h1', {}, 'Підтримати'), h('p', { class: 'lead' }, 'Реквізити організацій і картки онлайн-оплати поруч з ними. Організацію можна додати, перейменувати, сховати або видалити, на сайті кожна стає окремою вкладкою. Картку можна додати, змінити посилання, колір або сховати. Пошта для партнерств змінюється в розділі «Контакти і підвал».'));
  main.append(h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => {
    const ids = new Set(data.orgs.map(o => o.id)); let k = data.orgs.length + 1; while (ids.has('org' + k)) k++;
    data.orgs.push({ id: 'org' + k, name: U('Нова організація', 'New organization'), short: U('Нова організація', 'New organization'), note: '', hidden: false, pay_cards: [],
      accounts: [{ cur: 'UAH', hidden: false, rows: [
        { label: U('Номер рахунку, IBAN', 'Account number, IBAN'), value: U(), mono: true, copy: true },
        { label: U('Отримувач', 'Beneficiary'), value: U(), mono: false, copy: true },
        { label: U('Код ЄДРПОУ', 'EDRPOU code'), value: U(), mono: true, copy: true },
        { label: U('Юридична адреса', 'Legal address'), value: U(), mono: false, copy: true }] }] });
    openSet.add('o' + (data.orgs.length - 1)); markDirty(); re();
    setTimeout(() => main.querySelectorAll('h2.sec')[data.orgs.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  } }, '+ Додати організацію')));
  data.orgs.forEach((o, oi) => {
    const delOrg = async () => {
      if (!await ask('Видалити організацію?', '«' + (o.name.uk || 'Без назви') + '» разом з реквізитами й картками оплати зникне зі сторінки «Підтримати» після збереження. Якщо хочете лише тимчасово прибрати, вимкніть «Показувати на сайті».', 'Видалити', true)) return;
      data.orgs.splice(oi, 1); openSet.clear(); markDirty(); re();
    };
    const mv = d => { const j = oi + d; if (j < 0 || j >= data.orgs.length) return; [data.orgs[j], data.orgs[oi]] = [data.orgs[oi], data.orgs[j]]; openSet.clear(); markDirty(); re(); };
    main.append(h('div', { class: 'sechead' }, h('h2', {}, (o.name.uk || 'Без назви') + (o.hidden ? ' (приховано)' : '')),
      h('span', { class: 'actions' },
        h('button', { class: 'iconbtn', title: 'Вище', 'aria-label': 'Вище', onclick: () => mv(-1) }, svg(ICON.up)),
        h('button', { class: 'iconbtn', title: 'Нижче', 'aria-label': 'Нижче', onclick: () => mv(1) }, svg(ICON.down)),
        h('button', { class: 'iconbtn del', title: 'Видалити організацію', 'aria-label': 'Видалити організацію', onclick: delOrg }, svg(ICON.trash)))));
    main.append(h('div', { class: 'list' }, card('o' + oi, head(undefined, 'Назва організації', o.short.uk, o), () => [
      showToggle(o, re), bi('Повна назва', o, 'name', { hint: 'Так організацію підписано в заголовку реквізитів' }), bi('Коротка назва на вкладці', o, 'short', { max: 30, hint: 'Наприклад, «Благодійний фонд» або «Громадська організація»' })
    ], o.hidden)));
    accountsBox(main, o, oi, re);
    main.append(h('div', { class: 'toolbar mt12' }, h('button', { class: 'btn', onclick: () => { o.pay_cards.push({ title: U('Онлайн-переказ карткою', 'Online card payment'), text: U(), btn: U('Перейти до оплати', 'Go to payment'), link: '', color: 'blue', hidden: false }); openSet.add('pc' + oi + '-' + (o.pay_cards.length - 1)); markDirty(); re(); } }, '+ Додати картку оплати')));
    const list = h('div', { class: 'list' });
    o.pay_cards.forEach((c, ci) => list.append(card('pc' + oi + '-' + ci, head(undefined, c.title.uk, (c.color === 'blue' ? 'Синя' : 'Темна') + '  ' + c.link, c, [moveButtons(o.pay_cards, ci, re), delButton(o.pay_cards, ci, 'картку оплати', re)]), () => [
      bi('Заголовок', c, 'title', { max: 40 }), bi('Текст', c, 'text', { area: true, max: 200 }), bi('Напис на кнопці', c, 'btn', { max: 30 }),
      h('div', { class: 'row2' }, text('Посилання кнопки', c, 'link', { type: 'url', ph: 'https://…', check: okUrl }), select('Колір картки', c, 'color', [['ink', 'Темна'], ['blue', 'Синя']], re)),
      showToggle(c, re)
    ], c.hidden)));
    main.append(list);
  });
}

function accountsBox(main, o, oi, re) {
  o.accounts = o.accounts || [];
  main.append(h('div', { class: 'sechead sm' }, h('h3', {}, 'Реквізити по валютах'),
    h('button', { class: 'btn', onclick: () => {
      const last = o.accounts[o.accounts.length - 1];
      o.accounts.push({ cur: 'Нова валюта', hidden: false, rows: last ? JSON.parse(JSON.stringify(last.rows)) : [{ label: U('Номер рахунку, IBAN', 'Account number, IBAN'), value: U(), mono: true, copy: true }] });
      openSet.add('ac' + oi + '-' + (o.accounts.length - 1)); markDirty(); re();
    } }, '+ Додати валюту')));
  const list = h('div', { class: 'list' });
  o.accounts.forEach((a, ai) => list.append(card('ac' + oi + '-' + ai, head(undefined, a.cur || 'Без назви', a.rows.length + ' ' + (a.rows.length % 10 === 1 && a.rows.length % 100 !== 11 ? 'поле' : a.rows.length % 10 >= 2 && a.rows.length % 10 <= 4 && (a.rows.length % 100 < 10 || a.rows.length % 100 >= 20) ? 'поля' : 'полів'), a, [moveButtons(o.accounts, ai, re), delButton(o.accounts, ai, 'вкладку валюти', re)]), () => {
    const rows = h('div', { class: 'reqrows' });
    a.rows.forEach((r, ri) => rows.append(h('div', { class: 'reqrow' },
      h('div', { class: 'reqrow-top' }, h('b', {}, (ri + 1) + '. ' + (r.label.uk || 'Нове поле')), h('span', { class: 'actions' }, moveButtons(a.rows, ri, re), delButton(a.rows, ri, 'поле', re, null, true))),
      h('div', { class: 'row2' }, text('Назва поля', r.label, 'uk', { lang: 'UA', ph: 'Наприклад, SWIFT BIC' }), text('Назва поля', r.label, 'en', { lang: 'EN', ph: 'Наприклад, SWIFT BIC' })),
      h('div', { class: 'row2' }, text('Значення', r.value, 'uk', { lang: 'UA' }), text('Значення', r.value, 'en', { lang: 'EN', hint: 'Якщо порожньо, буде як українською. Номери й коди писати один раз не треба' })),
      h('div', { class: 'actions' }, toggle('Номер або код (рівний шрифт)', r, 'mono'), toggle('Кнопка «Копіювати»', r, 'copy')))));
    return [
      text('Назва вкладки', a, 'cur', { max: 12, hint: 'Зазвичай код валюти: UAH, EUR, USD, GBP, PLN', on: () => {} }),
      rows,
      h('div', { class: 'actions' }, h('button', { class: 'btn small', onclick: () => { a.rows.push({ label: U(), value: U(), mono: false, copy: true }); markDirty(); re(); } }, '+ Додати поле'), showToggle(a, re)),
      h('div', { class: 'hint' }, 'Поля показуються на сайті в тому порядку, що тут. Порожні поля не показуються. Нова вкладка копіює поля з останньої, лишається змінити значення.')
    ];
  }, a.hidden)));
  main.append(list);
}

function renderContacts(main) {
  const c = data.contacts;
  main.append(h('h1', {}, 'Контакти і підвал'), h('p', { class: 'lead' }, 'Ці дані показуються в підвалі кожної сторінки, на сторінках «Контакти» і «Підтримати» та в меню на телефоні.'));
  main.append(h('div', { class: 'list' }, h('div', { class: 'item' }, h('div', { class: 'item-body flat' },
    h('div', { class: 'row2' }, text('Пошта для загальних запитів', c, 'general', { type: 'email', check: okEmail }), text('Пошта для партнерств', c, 'partnership', { type: 'email', check: okEmail })),
    h('div', { class: 'row2' }, text('Пошта для медіа', c, 'media', { type: 'email', check: okEmail }),
      text('Телефон', c, 'phone', { check: v => /^\+?[\d ()-]{9,20}$/.test(v), hint: 'Як показувати, наприклад +38 098 265 90 51', on: () => { c.tel = '+' + c.phone.replace(/\D/g, ''); } })),
    bi('Юридична адреса', c, 'address'),
    text('Роки в підвалі', data.footer, 'years', { hint: 'Наприклад 2024–2027. Між роками коротке тире', ph: '2024–2027' })
  ))));
  renderSocials(main);
  data.seo = data.seo || { google: '', bing: '' };
  main.append(h('h2', { class: 'sec' }, 'Пошукові системи'), h('p', { class: 'lead' }, 'Коди підтвердження з Google Search Console і Bing Webmaster Tools. Вони доводять, що сайт ваш, і відкривають статистику пошуку. Вставте лише сам код, без тегу. Нічого не видно відвідувачам.'),
    h('div', { class: 'item' }, h('div', { class: 'item-body flat' }, h('div', { class: 'row2' },
      text('Google Search Console', data.seo, 'google', { ph: 'наприклад, aBcD1234…', check: v => !v || /^[\w-]{10,100}$/.test(v), hint: 'Search Console → Додати ресурс → Тег HTML → значення content' }),
      text('Bing Webmaster Tools', data.seo, 'bing', { ph: 'наприклад, 1A2B3C…', check: v => !v || /^[\w-]{10,100}$/.test(v), hint: 'Bing → Add site → HTML Meta Tag → значення content' })))));
}

const SOC_TYPES = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['youtube', 'YouTube'], ['telegram', 'Telegram'], ['tiktok', 'TikTok'], ['x', 'X (Twitter)'], ['threads', 'Threads'], ['whatsapp', 'WhatsApp']];
function renderSocials(main) {
  const re = () => renderView();
  const list = data.contacts.socials = data.contacts.socials || [];
  main.append(h('h2', { class: 'sec' }, 'Соцмережі'), h('p', { class: 'lead' }, 'Іконки в підвалі й у меню на телефоні. Іконка підставляється сама за назвою мережі.'),
    h('div', { class: 'toolbar' }, h('button', { class: 'btn', onclick: () => { list.push({ type: SOC_TYPES.find(t => !list.some(x => x.type === t[0]))?.[0] || 'youtube', url: '', hidden: false }); openSet.add('s' + (list.length - 1)); markDirty(); re(); } }, '+ Додати соцмережу')));
  const box = h('div', { class: 'list' });
  list.forEach((x, i) => box.append(card('s' + i, head(undefined, (SOC_TYPES.find(t => t[0] === x.type) || [0, x.type])[1], x.url || 'посилання не вказано', x, [moveButtons(list, i, re), delButton(list, i, 'соцмережу', re)]), () => [
    h('div', { class: 'row2' }, select('Мережа', x, 'type', SOC_TYPES, re), text('Посилання на сторінку', x, 'url', { type: 'url', ph: 'https://…', check: okUrl })),
    showToggle(x, re)], x.hidden)));
  main.append(box);
}
function renderVideo(main) {
  const v = data.video = data.video || { url: '', img: 'video' };
  const ytId = u => (/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/.exec(u || '') || [])[1];
  const st = h('div', { class: 'hint' });
  const upd = () => { st.textContent = ytId(v.url) ? 'Відео знайдено, на сайті воно відкриється у вікні поверх сторінки.' : 'Вставте посилання на відео з YouTube, наприклад https://www.youtube.com/watch?v=…'; };
  main.append(h('h1', {}, 'Відео на головній'), h('p', { class: 'lead' }, 'Блок «Ветерани для людей» на головній сторінці: обкладинка з кнопкою «Дивитися відео». Натискання відкриває відео з YouTube просто на сайті.'),
    h('div', { class: 'item' }, h('div', { class: 'item-body flat' },
      (() => { const f = text('Посилання на відео YouTube', v, 'url', { type: 'url', ph: 'https://www.youtube.com/watch?v=…', check: u => !!ytId(u), on: upd }); f.append(st); return f; })(),
      imagePicker(v, 'img', 'video', { label: 'Обкладинка відео', alt: true }))));
  upd();
}
function renderReports(main) {
  const re = () => renderView();
  main.append(h('h1', {}, 'Звітність'), h('p', { class: 'lead' }, 'Кожен звіт стає карткою з роком, назвою і кнопками. PDF відкривається просто в браузері, тому для звітів краще PDF. Word і Excel відвідувач завантажить файлом.'),
    h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { data.reports.unshift({ title: U(), desc: U(), year: String(new Date().getFullYear()), file: '', size: '', hidden: false }); openSet.add('r0'); markDirty(); re(); } }, '+ Додати звіт')));
  const list = h('div', { class: 'list' });
  data.reports.forEach((r, i) => list.append(card('r' + i, head(undefined, r.title.uk, r.year + '  ' + (r.file ? r.file.split('.').pop().toUpperCase() + ' ' + r.size : 'файл не додано'), r, [moveButtons(data.reports, i, re), delButton(data.reports, i, 'звіт', re, it => forgetFile(it.file))]), () => {
    const inp = h('input', { type: 'file', accept: '.pdf,.docx,.doc,.xlsx,.xls' });
    const info = h('div', { class: 'hint' }, r.file ? 'Файл: ' + r.file : 'Файл ще не додано');
    inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return;
      let ext; try { ext = await checkDoc(f, 40); } catch (e) { toast(e.message, 'bad'); inp.value = ''; return; }
      if (r.file) forgetFile(r.file);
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
  data.people.forEach(g => { req(g.group.uk, 'категорія людей без назви'); g.items.forEach(p => { if (!p.hidden) req(p.name.uk, 'людина без імені'); }); });
  data.news.forEach(n => { if ((n.body && (bodyLen(n.body.uk) > BODY_MAX || bodyLen(n.body.en) > BODY_MAX))) e.push('текст новини «' + (n.title.uk || '').slice(0, 30) + '» довший за 15 000 знаків'); (n.docs || []).forEach(d => req(d.name.uk, 'документ без назви в новині «' + (n.title.uk || '').slice(0, 30) + '»')); });
  data.news.forEach(n => { if (n.seo_title && ((n.seo_title.uk || '').length > 90 || (n.seo_title.en || '').length > 90)) e.push('заголовок для пошуку задовгий'); });
  data.orgs.forEach(o => (o.accounts || []).forEach(a => { if (!a.hidden) { req(a.cur, 'вкладка реквізитів без назви'); a.rows.forEach(r => { if ((r.value.uk || r.value.en) && !r.label.uk) e.push('поле реквізитів без назви (' + a.cur + ')'); }); } }));
  data.orgs.forEach(o => { req(o.name.uk, 'організація без назви'); req(o.short.uk, 'організація без короткої назви'); });
  { const sh = data.orgs.filter(o => !o.hidden).map(o => (o.short.uk || '').trim().toLowerCase()); if (new Set(sh).size !== sh.length) e.push('у двох організацій однакова коротка назва, на сайті вкладки не розрізнити'); }
  if (!data.orgs.some(o => !o.hidden)) e.push('на сторінці «Підтримати» не лишилося жодної організації');
  data.orgs.forEach(o => o.pay_cards.forEach(c => { if (!c.hidden && (!c.link || !okUrl(c.link))) e.push('картка оплати без правильного посилання'); }));
  data.reports.forEach(r => { if (!r.hidden) { req(r.file, 'звіт без файлу'); req(r.title.uk, 'звіт без назви'); } });
  const c = data.contacts;
  ['general', 'partnership', 'media'].forEach(k => { if (!okEmail(c[k] || '')) e.push('неправильна пошта'); });
  (c.socials || []).forEach(x => { if (!x.hidden && (!x.url || !okUrl(x.url))) e.push('соцмережа без правильного посилання'); });
  if (data.video && data.video.url && !/(?:v=|youtu\.be\/|shorts\/|embed\/)[\w-]{11}/.test(data.video.url)) e.push('посилання на відео не з YouTube');
  if (data.seo) ['google', 'bing'].forEach(k => { if (data.seo[k] && !/^[\w-]{10,100}$/.test(data.seo[k])) e.push('неправильний код підтвердження ' + k); });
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
  const NAVI = {
    home: ['M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4 16l4.5-4.5 3 3L15 11l5 5', 'M9 9.5h.01'],
    facts: ['M5 20V11', 'M12 20V4', 'M19 20v-6'],
    video: ['M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M10.5 9.5l4 2.5-4 2.5z'],
    partners: ['M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M2.5 19a5.5 5.5 0 0 1 11 0', 'M16 11a3 3 0 1 0 0-6', 'M18 13.6a5.5 5.5 0 0 1 3.5 5.4'],
    news: ['M5 4h11a2 2 0 0 1 2 2v12a2 2 0 0 0 2 2H7a2 2 0 0 1-2-2z', 'M9 8h5', 'M9 12h5', 'M9 16h3'],
    people: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M5 20a7 7 0 0 1 14 0'],
    support: ['M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
    reports: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5', 'M9 13h6', 'M9 17h4'],
    contacts: ['M4 6h16v12H4z', 'M4 7l8 6 8-6'],
    texts: ['M6 7h12', 'M6 12h12', 'M8 17h8']
  };
  const navBtn = v => h('button', { 'data-v': v, onclick: () => { view = v; window.scrollTo(0, 0); renderView(); } },
    h('span', { class: 'nic' }, svg(NAVI[v])), h('span', {}, VIEWS[v][0].replace('Головна: ', '')));
  const side = h('nav', { class: 'side', 'aria-label': 'Розділи' },
    h('small', {}, 'Головна'), ...['home', 'facts', 'video', 'partners'].map(navBtn),
    h('small', {}, 'Сторінки'), ...['news', 'people', 'support', 'reports'].map(navBtn),
    h('small', {}, 'Загальне'), ...['contacts', 'texts'].map(navBtn));
  $app.append(
    h('header', { class: 'top' }, h('span', { class: 'brand' }, h('img', { src: 'logo.svg', alt: 'Альянс Ветеранів', width: 114, height: 40 }), h('span', { class: 'adm' }, 'Адмін-панель')),
      h('span', { id: 'dirty', class: 'dirty' }, ''),
      h('a', { class: 'btn ghost small', href: SITE_ROOT + 'index.html', target: '_blank', rel: 'noopener' }, 'Сайт'),
      h('button', { id: 'pub', class: 'btn primary', onclick: publish }, 'Зберегти на сайті'),
      h('button', { class: 'btn ghost small', onclick: () => { if (((!touched || JSON.stringify(data) === original) && !pending.size && !deletes.size) || confirm('Є незбережені зміни. Вийти без збереження?')) logout(); } }, 'Вийти')),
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
