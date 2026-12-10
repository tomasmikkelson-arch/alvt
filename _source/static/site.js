{
const d = document, root = d.documentElement;
root.classList.remove('no-js');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || matchMedia('(max-width: 599px)').matches;
const DPR = () => Math.min(lowPower ? 1 : 1.5, devicePixelRatio || 1);
let heroP = 0;

/* images: local copy, then original site, then brand fallback */
const fail = img => { const m = img.closest('.media,.logo-img'); if (m) m.classList.add('failed'); };
const onErr = img => {
  const o = img.dataset.orig;
  if (o && img.getAttribute('src') !== o && !img.dataset.tried) { img.dataset.tried = 1; img.src = o; }
  else fail(img);
};
d.querySelectorAll('img[data-orig]').forEach(img => {
  if (img.complete && img.naturalWidth === 0) onErr(img);
  img.addEventListener('error', () => onErr(img));
});

/* header */
const hdr = d.querySelector('.hdr');
let lastY = scrollY;
const onScroll = () => {
  if (!hdr) return;
  const y = scrollY, dy = y - lastY;
  hdr.classList.toggle('solid', y > 24 || !hdr.classList.contains('on-hero'));
  /* hide while reading down, show as soon as the reader scrolls up */
  if (y < 120) hdr.classList.remove('hide');
  else if (dy > 8 && !d.querySelector('.mm.open')) { hdr.classList.add('hide'); d.activeElement && hdr.contains(d.activeElement) && d.activeElement.blur(); }
  else if (dy < -8) hdr.classList.remove('hide');
  if (Math.abs(dy) > 8 || y < 120) lastY = y;
};
addEventListener('scroll', onScroll, { passive: true }); onScroll();
hdr && hdr.addEventListener('focusin', () => hdr.classList.remove('hide'));

/* mobile menu */
const mm = d.querySelector('.mm'), burger = d.querySelector('.burger');
const setMenu = open => {
  if (!mm) return;
  mm.classList.toggle('open', open); burger && burger.setAttribute('aria-expanded', open);
  d.body.style.overflow = open ? 'hidden' : '';
  mm.querySelectorAll('.mm-anim').forEach((a, i) => a.style.transitionDelay = open ? (60 + i * 45) + 'ms' : '0ms');
  if (open) mm.scrollTop = 0;
  if (open) mm.querySelector('.mm-close').focus(); else burger && burger.focus({ preventScroll: true });
};
burger && burger.addEventListener('click', () => setMenu(true));
mm && mm.querySelector('.mm-close').addEventListener('click', () => setMenu(false));
mm && mm.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', e => { if (e.key === 'Escape' && mm && mm.classList.contains('open')) setMenu(false); });

/* reveal + counters */
const counters = el => {
  const n = +el.dataset.n, t0 = performance.now() + 250, dur = 1800;
  const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / dur)), e = 1 - Math.pow(1 - k, 4);
    el.textContent = Math.round(n * e); if (k < 1) requestAnimationFrame(step); };
  reduce ? (el.textContent = n) : requestAnimationFrame(step);
};
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in');
  e.target.querySelectorAll('[data-n]').forEach(counters);
  io.unobserve(e.target);
}), { rootMargin: '0px 0px -8% 0px' });
d.querySelectorAll('.rv').forEach((el, i) => { el.style.transitionDelay = (el.dataset.d || 0) + 'ms'; io.observe(el); });
if (!reduce) d.querySelectorAll('[data-n]').forEach(el => el.textContent = '0');

/* home: directions hover stage */
const dirs = [...d.querySelectorAll('.dir[data-i]')], stage = [...d.querySelectorAll('.dir-stage .media')];
const pick = i => { dirs.forEach((x, j) => x.classList.toggle('on', j === i)); stage.forEach((x, j) => x.classList.toggle('on', j === i)); };
dirs.forEach((x, i) => { x.addEventListener('mouseenter', () => pick(i)); x.addEventListener('focus', () => pick(i)); });
if (dirs.length) pick(0);

/* news filter */
const chips = [...d.querySelectorAll('.chip[data-f]')];
chips.forEach(c => c.addEventListener('click', () => {
  chips.forEach(x => x.setAttribute('aria-pressed', x === c));
  const f = c.dataset.f; let first = true;
  d.querySelectorAll('.cards .card[data-cats]').forEach(card => {
    const show = f === 'all' || card.dataset.cats.split(' ').includes(f);
    card.classList.toggle('hide', !show);
    card.classList.toggle('feat', show && first && f === 'all'); if (show) first = false;
  });
  try { history.replaceState(null, '', f === 'all' ? location.pathname : '#' + f); } catch (e) {}
}));
if (chips.length && location.hash) { const c = chips.find(x => x.dataset.f === location.hash.slice(1)); c && c.click(); }

/* tabs (support) */
d.querySelectorAll('[role=tablist]').forEach(list => {
  const tabs = [...list.querySelectorAll('[role=tab]')];
  tabs.forEach(t => t.addEventListener('click', () => {
    tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on);
      const p = d.getElementById(x.getAttribute('aria-controls')); p && p.classList.toggle('on', on); });
  }));
});

/* copy */
const ico = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
d.querySelectorAll('.copy[data-copy]').forEach(b => b.addEventListener('click', async () => {
  const html = b.innerHTML, v = b.dataset.copy === '__url__' ? location.href : b.dataset.copy;
  try { await navigator.clipboard.writeText(v); }
  catch (e) { const t = d.createElement('textarea'); t.value = v; d.body.appendChild(t); t.select(); try { d.execCommand('copy'); } catch (_) {} t.remove(); }
  b.classList.add('ok'); b.innerHTML = ico + 'Скопійовано';
  setTimeout(() => { b.classList.remove('ok'); b.innerHTML = html; }, 1800);
}));

/* video in a pop-up */
const vt = d.querySelector('.vthumb[data-yt]');
if (vt) {
  const m = d.createElement('div'); m.className = 'vmodal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = '<div class="vm-box"><button class="vm-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button><div class="vm-frame"></div><a class="vm-yt" href="' + vt.href + '" rel="noopener">YouTube</a></div>';
  d.body.appendChild(m);
  const frame = m.querySelector('.vm-frame');
  const close = () => { m.classList.remove('open'); d.body.style.overflow = ''; setTimeout(() => frame.innerHTML = '', 250); vt.focus(); };
  vt.addEventListener('click', e => {
    e.preventDefault();
    frame.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + vt.dataset.yt + '?autoplay=1&rel=0" title="Video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    m.classList.add('open'); d.body.style.overflow = 'hidden'; m.querySelector('.vm-x').focus();
  });
  m.querySelector('.vm-x').addEventListener('click', close);
  m.addEventListener('click', e => { if (e.target === m) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) close(); });
}

/* reading progress */
const rb = d.querySelector('.read-bar i'), pr = d.querySelector('.prose:not([hidden])');
if (rb) { const upd = () => { const art = d.querySelector('.art'); if (!art) return; const r = art.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (innerHeight * .5 - r.top) / r.height)); rb.style.width = (p * 100).toFixed(1) + '%'; };
  addEventListener('scroll', upd, { passive: true }); upd(); }

/* year */
d.querySelectorAll('[data-year]').forEach(x => x.textContent = new Date().getFullYear());


/* language: instant switch in place; every page also has its own address per language
   (/page.html and /en/page.html), so links and the address follow the switch */
const cssLink = d.querySelector('link[rel=stylesheet][href*="assets/style.css"]');
const SITE_ROOT = cssLink ? cssLink.href.replace(/assets\/style\.css.*$/, '') : '';
const isPage = rest => /^(en\/)?([\w.-]+\/)*([\w.-]+\.html)?([?#].*)?$/.test(rest) && !/^(assets|img)\//.test(rest.replace(/^en\//, ''));
const toLang = (u, l) => {
  if (!SITE_ROOT || u.indexOf(SITE_ROOT) !== 0) return u;
  let rest = u.slice(SITE_ROOT.length);
  if (!isPage(rest)) return u;
  rest = rest.replace(/^en\//, '');
  return SITE_ROOT + (l === 'en' ? 'en/' : '') + rest;
};
let absolutized = false;
const absolutize = () => {
  if (absolutized) return; absolutized = true;
  const abs = v => { try { return new URL(v, d.baseURI).href; } catch (e) { return v; } };
  d.querySelectorAll('[src]').forEach(el => { const v = el.getAttribute('src'); if (v && !/^(data:|https?:|blob:)/.test(v)) el.setAttribute('src', abs(v)); });
  d.querySelectorAll('[srcset]').forEach(el => el.setAttribute('srcset', el.getAttribute('srcset').split(',').map(x => { const p = x.trim().split(/\s+/); p[0] = abs(p[0]); return p.join(' '); }).join(', ')));
  d.querySelectorAll('a[href], link[href]').forEach(a => { const v = a.getAttribute('href'); if (v && !/^(#|mailto:|tel:|https?:|javascript:|data:)/.test(v)) a.setAttribute('href', abs(v)); });
};
const setLang = (l, anim) => {
  const apply = () => {
    if (l === 'en') { root.dataset.lang = 'en'; root.lang = 'en'; } else { delete root.dataset.lang; root.lang = 'uk'; }
    const t = d.querySelector(`meta[name=title-${l}]`); if (t) d.title = t.content;
    const ds = d.querySelector(`meta[name=desc-${l}]`), md = d.querySelector('meta[name=description]'); if (ds && md) md.content = ds.content;
  };
  absolutize();
  d.querySelectorAll('a[href]').forEach(a => { const v = a.getAttribute('href'); if (/^https?:/.test(v)) a.setAttribute('href', toLang(v, l)); });
  try { history.replaceState(history.state, '', toLang(location.href, l)); } catch (e) {}
  if (anim && d.startViewTransition && !reduce) d.startViewTransition(apply); else apply();
};
d.querySelectorAll('[data-lang-toggle]').forEach(b => b.addEventListener('click', () => setLang(root.dataset.lang === 'en' ? 'uk' : 'en', true)));
d.querySelectorAll('[data-lang-set]').forEach(b => b.addEventListener('click', () => { const l = b.dataset.langSet; if ((root.dataset.lang === 'en' ? 'en' : 'uk') !== l) setLang(l, true); }));
/* menu: the list of areas opens in place */
d.querySelectorAll('.mm-acc').forEach(b => b.addEventListener('click', () => b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') === 'true' ? 'false' : 'true')));

/* hero scroll progress */
const hero = d.querySelector('.hero');
if (hero && !reduce) {
  let tk = false;
  const upd = () => { tk = false; const p = Math.min(1, Math.max(0, scrollY / (hero.offsetHeight * .8))); heroP = p; hero.style.setProperty('--p', p.toFixed(3)); };
  addEventListener('scroll', () => { if (!tk) { tk = true; requestAnimationFrame(upd); } }, { passive: true }); upd();
}

/* gallery: buttons, arrows, drag */
const gal = d.querySelector('.gallery');
if (gal) {
  const step = dir => { const it = gal.querySelector('.g-item'); gal.scrollBy({ left: dir * (it ? it.offsetWidth + 16 : 400), behavior: reduce ? 'auto' : 'smooth' }); };
  d.querySelectorAll('.g-btn').forEach(b => b.addEventListener('click', () => step(+b.dataset.g)));
  gal.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } });
  let down = false, sx = 0, sl = 0, moved = 0;
  gal.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; moved = 0; sx = e.clientX; sl = gal.scrollLeft; });
  addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx)); if (moved > 4) gal.classList.add('drag'); gal.scrollLeft = sl - dx; });
  addEventListener('pointerup', () => { if (!down) return; down = false; setTimeout(() => gal.classList.remove('drag'), 0); });
  gal.addEventListener('click', e => { if (moved > 4) { e.preventDefault(); moved = 0; } }, true);
}

/* clouds: soft sprites drifting in the hero sky */
d.querySelectorAll('canvas[data-clouds]').forEach(cv => {
  const ctx = cv.getContext('2d'); let W = 0, H = 0, dpr = 1, vis = true, last = 0;
  const sprite = (w, h, warm) => {
    const c = d.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const puffs = 58;
    for (let i = 0; i < puffs; i++) {
      const x = w * (.27 + .46 * Math.random()), base = h * .66;
      const r = h * (.13 + Math.random() * .15) * (1 - Math.abs(x / w - .5) * .8);
      const y = base - Math.random() * h * .3 * (1 - Math.abs(x / w - .5) * 1.4);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const col = warm ? '255,236,222' : '238,234,255';
      gr.addColorStop(0, `rgba(${col},${.16 + Math.random() * .12})`); gr.addColorStop(.6, `rgba(${col},.06)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.save(); g.translate(x, y); g.scale(1.7, .62); g.translate(-x, -y); g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); g.restore();
    }
    return c;
  };
  let clouds = [];
  const make = () => {
    const n = W < 760 ? 6 : 9;
    clouds = Array.from({ length: n }, (_, i) => {
      const low = i % 3 === 2, s = (low ? .9 : .5 + Math.random() * .8) * Math.max(.7, W / 1440);
      const w = 520 * s, h = 190 * s;
      return { img: sprite(Math.round(w), Math.round(h), low), x: Math.random() * (W + w) - w, y: low ? H * (.66 + Math.random() * .2) : H * (Math.random() * .2) - h * .35,
        w, h, v: (.06 + Math.random() * .12) * (low ? .7 : 1), a: low ? .5 : .45 + Math.random() * .35, k: low ? .4 : 1 };
    });
  };
  const size = () => { const r = cv.getBoundingClientRect(); dpr = 1; W = r.width; H = r.height;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); make(); };
  const draw = () => { ctx.clearRect(0, 0, W, H); const p = heroP;
    for (const c of clouds) { ctx.globalAlpha = c.a; ctx.drawImage(c.img, c.x, c.y - p * 120 * c.k, c.w, c.h); } ctx.globalAlpha = 1; };
  let craf = 0;
  const tick = t => { if (!vis) { craf = 0; return; } craf = requestAnimationFrame(tick); if (d.hidden || t - last < 33) return; const dt = Math.min(3, (t - (last || t)) / 16.67); last = t;
    for (const c of clouds) { c.x += c.v * dt; if (c.x > W + 20) c.x = -c.w - Math.random() * 200; } draw(); };
  size(); new ResizeObserver(size).observe(cv);
  if (reduce) { draw(); return; }
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis && !craf) { last = 0; craf = requestAnimationFrame(tick); } }).observe(cv);
});

/* ---------- birds (first version: light gull silhouettes) ---------- */
const LIGHT = [226, 228, 255], DEEP = [18, 24, 140], PALE = [235, 232, 252];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
function flock(cv, opt) {
  const ctx = cv.getContext('2d'); let W = 0, H = 0, dpr = 1, birds = [], vis = true, last = 0;
  const mouse = { x: -1e4, y: -1e4 };
  const size = () => {
    const r = cv.getBoundingClientRect(); dpr = opt.dpr1 ? 1 : DPR();
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(opt.count * (lowPower ? .6 : 1) * Math.min(1, Math.max(.45, W / 1400)));
    if (birds.length !== n) birds = Array.from({ length: n }, () => spawn(true));
  };
  const spawn = anywhere => {
    const near = opt.near && Math.random() < opt.near;
    const z = near ? opt.nMin + Math.random() * (opt.nMax - opt.nMin) : opt.zMin + Math.random() * (opt.zMax - opt.zMin);
    return { x: anywhere ? Math.random() * W : -40 - Math.random() * W * .3,
      y: anywhere ? Math.random() * H : H * (.35 + Math.random() * .75),
      z, vx: (.35 + Math.random() * .5) * z * opt.speed, vy: -(.08 + Math.random() * .22) * z * opt.speed,
      ph: Math.random() * 6.28, fs: .07 + Math.random() * .05, wob: Math.random() * 6.28, amp: .9 + Math.random() * .25, glide: 0 };
  };
  const colorAt = (x, y) => {
    if (opt.pale) return PALE;
    const t = Math.min(1, Math.max(0, (x + 40) / (W * .28)));   // light as they fly in, deep blue after a quarter of the way
    return mix(LIGHT, DEEP, t * t * (3 - 2 * t));
  };
  const draw = (b, f) => {
    const s = 10 * b.z, a = Math.atan2(b.vy, b.vx) * .5, tip = -s * .62 * f, mid = -s * .2 * f;
    const c = colorAt(b.x, b.y);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
    ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${opt.alpha * (.55 + b.z * .45)})`;
    ctx.beginPath();
    ctx.moveTo(-s * .12, 0);
    ctx.quadraticCurveTo(-s * .42, mid - s * .12, -s, tip);
    ctx.quadraticCurveTo(-s * .45, mid + s * .14, -s * .08, s * .16);
    ctx.lineTo(s * .08, s * .16);
    ctx.quadraticCurveTo(s * .45, mid + s * .14, s, tip);
    ctx.quadraticCurveTo(s * .42, mid - s * .12, s * .12, 0);
    ctx.quadraticCurveTo(s * .22, -s * .1, s * .3, -s * .06);
    ctx.quadraticCurveTo(s * .14, -s * .18, 0, -s * .12);
    ctx.closePath(); ctx.fill(); ctx.restore();
  };
  const tick = t => {
    if (!vis) { raf = 0; return; }
    raf = requestAnimationFrame(tick);
    if (d.hidden || t - last < opt.ms) return;
    const dt = Math.min(2.5, (t - (last || t)) / 16.67); last = t;
    ctx.clearRect(0, 0, W, H);
    for (const b of birds) {
      b.ph += b.fs * dt * (1 + b.z * .2); b.wob += .01 * dt;
      const dx = b.x - mouse.x, dy = b.y - mouse.y, dd = dx * dx + dy * dy;
      if (dd < 16000) { const k = (1 - dd / 16000) * .6; b.x += dx / Math.sqrt(dd + 1) * k * 3 * dt; b.y += dy / Math.sqrt(dd + 1) * k * 3 * dt; }
      b.x += b.vx * dt; b.y += (b.vy + Math.sin(b.wob) * .15) * dt;
      if (b.x > W + 40 || b.y < -40) Object.assign(b, spawn(false));
      draw(b, Math.sin(b.ph));
    }
  };
  const still = () => { ctx.clearRect(0, 0, W, H); birds.forEach(b => draw(b, Math.sin(b.ph))); };
  size(); new ResizeObserver(() => { size(); if (reduce) still(); }).observe(cv);
  if (reduce) { still(); return; }
  let raf = 0;
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis && !raf) { last = 0; raf = requestAnimationFrame(tick); } }).observe(cv);
  if (opt.mouse) {
    const host = cv.parentElement;
    host.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    host.addEventListener('pointerleave', () => { mouse.x = mouse.y = -1e4; });
  }
}
d.querySelectorAll('canvas[data-birds]').forEach(cv => {
  const o = { back: { count: 66, zMin: .5, zMax: 1.15, near: .18, nMin: 1.6, nMax: 2.8, speed: .9, alpha: .68, mouse: true, ms: 22 },
              cta: { count: 20, zMin: .4, zMax: 1.2, speed: .8, alpha: .45, pale: true, ms: 40, dpr1: true },
              foot: { count: 16, zMin: .4, zMax: 1, speed: .6, alpha: .2, pale: true, ms: 40, dpr1: true } }[cv.dataset.birds];
  if (!o) return;
  flock(cv, o);
});

if (hero) new IntersectionObserver(([e]) => hero.classList.toggle('off', !e.isIntersecting)).observe(hero);
/* hero glow follows the pointer a little */
if (hero && !reduce) {
  let pm = null;
  hero.addEventListener('pointermove', e => { if (pm) return; pm = requestAnimationFrame(() => { pm = null; const r = hero.getBoundingClientRect();
    hero.style.setProperty('--mx', ((e.clientX - r.left) / r.width - .5).toFixed(3)); hero.style.setProperty('--my', ((e.clientY - r.top) / r.height - .5).toFixed(3)); }); });
}
requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('ready')));
const mk = d.querySelector('.mark-big'); if (mk) setTimeout(() => mk.classList.add('done'), reduce ? 0 : 2300);
}
