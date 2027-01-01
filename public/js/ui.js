// Interface pieces shared by both games (app.js and mystery.js): icons, toasts, bottom sheets, the back
// gesture, light/dark theme, sharing and the first screen. Nothing here knows about a particular game.
import { ANIMALS, pet } from './pets.js';
import { USERNAME_RE, ls } from './backend.js';
import { parseKey } from './puzzle.js';

export const $ = (s, r = document) => r.querySelector(s);
export const app = $('#app');
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const ico = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;
export const I = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v4M8 21h8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  friends: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c.8-3.5 3.5-5 7-5s6.2 1.5 7 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.5c2.8 0 4.5 1.3 5 4"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4l13 8-13 8z"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  eraser: '<path d="M20 20H9L4 15a2 2 0 0 1 0-3l8-8a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-7 8"/><path d="M7 11l6 6"/>',
  pencil: '<path d="M4 20l1-5L16 4a2.1 2.1 0 0 1 3 3L8 18z"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.1 1.1M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  flame: '<path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z"/>',
  star: '<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.5 5.7 21l1.5-7L2 9.3l7-.8z"/>',
};

export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const NO_PLAYER = 'That Google account is not linked to a player. Only players who linked Google before clearing data can restore.';
export const IN_APP = 'Google sign-in does not work in this app. Open petdoku101.web.app in Chrome or Safari.';
export const fmtDate = (k, o = { weekday: 'short', day: 'numeric', month: 'short' }) => parseKey(k).toLocaleDateString(undefined, o);

let toastT;
export function toast(msg, ms = 2200) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
export const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* unsupported */ } };

// Back gesture / back button: every screen layer on top of the base page (a game, a non-home tab, a sheet,
// the how-to) owns one slot. While any layer is open there is exactly one extra history entry, so "back"
// closes the top layer instead of leaving the app; with no layer open, back behaves normally.
export const nav = { layers: [], armed: false, pending: false };
export function syncHistory() {
  if (nav.pending) return;
  const want = nav.layers.length > 0;
  if (want && !nav.armed) { history.pushState({ pd: 1 }, ''); nav.armed = true; }
  else if (!want && nav.armed) { nav.pending = true; nav.armed = false; history.back(); }
}
export function addLayer(close, kind = 'sheet') { const l = { close, kind }; nav.layers.push(l); syncHistory(); return l; }
export function removeLayer(l) { const k = nav.layers.indexOf(l); if (k >= 0) nav.layers.splice(k, 1); syncHistory(); }
export function dropKind(kind) { nav.layers = nav.layers.filter((l) => l.kind !== kind); syncHistory(); }
window.addEventListener('popstate', () => {
  if (nav.pending) { nav.pending = false; syncHistory(); return; }
  nav.armed = false;                 // the user stepped back onto the base entry
  const l = nav.layers.pop();
  l?.close();
  syncHistory();                     // re-arm if layers remain
});

export function sheet(html, onClose) {
  const el = document.createElement('div');
  el.className = 'scrim';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button type="button" class="grab" data-close aria-label="Close"></button>${html}</div>`;
  // A sheet opens over the button that was just tapped, so the second tap of a double tap must not press what is now there.
  const born = performance.now();
  el.addEventListener('click', (e) => { if (performance.now() - born < 400) e.stopImmediatePropagation(); }, true);
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) end(calm ? 0 : 320); });
  // Swipe down to close: a drag that starts while the sheet is scrolled to the top moves it with the finger. One that starts lower only scrolls.
  const sh = el.firstElementChild; let y0 = null, dy = 0, t0 = 0, drag = false;
  const settle = (to, ms) => { sh.style.transition = `transform ${ms}ms var(--ease)`; sh.style.transform = to; };
  sh.addEventListener('touchstart', (e) => { y0 = e.touches.length === 1 && sh.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; drag = false; t0 = Date.now(); }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const d = e.touches[0].clientY - y0;
    if (!drag) { if (d > 6) { drag = true; sh.style.animation = 'none'; sh.style.transition = 'none'; } else return; }
    e.preventDefault(); dy = Math.max(0, d); sh.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const release = (cancel) => {
    if (!drag) { y0 = null; return; }
    const flick = dy / Math.max(1, Date.now() - t0) > 0.6; // px per ms
    y0 = null; drag = false;
    if (!cancel && (dy > 120 || (flick && dy > 40))) end(200); else { dy = 0; settle('translateY(0)', 250); }
  };
  sh.addEventListener('touchend', () => release(false));
  sh.addEventListener('touchcancel', () => release(true));
  // The player closing it (tap outside, Close, back, swipe) slides it down over `ms`. Code calls remove(), which is instant,
  // because it opens something else next.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = addLayer(() => end(calm ? 0 : 320));
  const drop = el.remove.bind(el); let gone = false;
  const end = (ms) => {
    if (gone) return; gone = true;
    if (ms) { el.classList.add('closing'); sh.style.animation = 'none'; settle(`translateY(${dy + innerHeight - sh.getBoundingClientRect().top}px)`, ms); sh.style.transitionTimingFunction = 'cubic-bezier(.4, 0, .6, 1)'; setTimeout(drop, ms); } else drop();
    removeLayer(layer); onClose?.();
  };
  el.remove = () => end(0);
  document.body.append(el);
  return el;
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Banners at the top of Home: one row to swipe. With podiums (`tall`) every slide is as tall as a podium and the `slim` banners share
// the last one; without, the row is slim with one banner a slide. So its height never changes while it slides.
// With two or more slides there is a dot for each, and the row slides by itself: the active dot fills up in 4 seconds (a CSS animation)
// and its end brings the next slide; after the last comes the first. A touch empties the dot; a mouse over the row, keyboard focus or an open sheet holds it (app.css);
// choosing a level on a podium stops it until Home opens again. No animation under prefers-reduced-motion, so no sliding.
const dots = (n) => [...Array(n)].map((_, i) => `<button type="button" aria-label="Show banner ${i + 1}" aria-pressed="${!i}"></button>`).join('');
export function banners(tall, slim, newsFirst) {
  const news = tall.length && slim.length ? [`<section class="newsb"><h2>What's new</h2>${slim.join('')}</section>`] : slim;
  const list = newsFirst ? [...news, ...tall] : [...tall, ...news];
  return list.length ? `<section class="caro ${tall.length ? 'tall' : ''}" aria-label="News">${list.join('')}</section><div class="cdots">${dots(list.length)}</div>` : '';
}
export function bindBanners(el) {
  const row = $('.caro', el); if (!row) return;
  const box = $('.cdots', el), count = () => row.children.length, wrap = (x) => ((x % count()) + count()) % count();
  let p = 0, run = 0, drag = null, moved = false; // p: the slide in view, a fraction while moving. It may run past either end: the row is a circle
  const place = () => [...row.children].forEach((s, k) => { let d = wrap(k - p); if (d > count() / 2) d -= count(); s.style.transform = d ? `translateX(calc(${d} * (100% + 16px)))` : ''; });
  const go = (to) => {
    const from = p, t0 = performance.now(), ms = calm() ? 0 : 380;
    [...row.children].forEach((s, k) => { s.inert = k !== wrap(to); });
    [...box.children].forEach((d, k) => d.setAttribute('aria-pressed', k === wrap(to)));
    cancelAnimationFrame(run);
    const frame = (t) => { const x = ms ? Math.min(1, Math.max(0, t - t0) / ms) : 1; p = x < 1 ? from + (to - from) * (1 - (1 - x) ** 3) : wrap(to); place(); if (x < 1) run = requestAnimationFrame(frame); };
    frame(t0);
  };
  box.addEventListener('click', (e) => { const i = [...box.children].indexOf(e.target); if (i < 0) return; let d = wrap(i - Math.round(p)); if (d > count() / 2) d -= count(); go(Math.round(p) + d); });
  box.addEventListener('animationend', () => go(Math.round(p) + 1));
  row.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; moved = false; cancelAnimationFrame(run); drag = { x: e.clientX, y: e.clientY, at: e.timeStamp, p }; box.classList.add('hold'); });
  row.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary || count() < 2) return;
    const dx = e.clientX - drag.x;
    if (!moved) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return; moved = true; row.setPointerCapture(e.pointerId); }
    p = drag.p - dx / (row.firstElementChild.offsetWidth + 16); place();
  });
  const drop = (e) => {
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX - drag.x, far = moved && e.type === 'pointerup' && Math.abs(dx) > (e.timeStamp - drag.at < 300 ? 24 : row.clientWidth * .25);
    go(!far ? Math.round(drag.p) : dx < 0 ? Math.floor(drag.p) + 1 : Math.ceil(drag.p) - 1);
    drag = null; box.classList.remove('hold'); setTimeout(() => { moved = false; });
  };
  for (const end of ['pointerup', 'pointercancel']) row.addEventListener(end, drop);
  row.addEventListener('pointerleave', (e) => { if (!moved) drop(e); });
  row.addEventListener('dragstart', (e) => e.preventDefault()); // a link must not be dragged out of the page
  row.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } else if (e.target.closest('.filt')) box.classList.add('still'); }, true);
  row.addEventListener('dropped', () => { p = 0; if (count()) go(0); });
  go(0);
}
// Takes a podium without results out. When it was the last one, the row becomes slim.
export function dropBanner(b) {
  const row = b.parentElement, news = $('.newsb', row);
  b.remove();
  if (!$('.champb', row)) { row.classList.remove('tall'); news?.replaceWith(...[...news.children].slice(1)); }
  row.nextElementSibling.innerHTML = dots(row.children.length); row.dispatchEvent(new Event('dropped'));
}

// Local and preview-channel pages.
export const TEST_HOST = /^(localhost|127\.0\.0\.1)$|--/.test(location.hostname);

// Theme: 'light' or 'dark' once the player has chosen one (purr:theme); until then the phone's own setting decides.
export const darkNow = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
export function applyTheme(t) {
  const root = document.documentElement, meta = document.querySelector('meta[name="theme-color"]');
  if (t) root.dataset.theme = t; else delete root.dataset.theme;
  if (meta) meta.content = getComputedStyle(root).getPropertyValue('--paper').trim();
}
// Petdoku: hopping pets. Mystery: a magnifying glass that searches the dark for them.
export const runner = (label = 'Fetching scores…') => {
  const row = [0, 3, 2, 5].map((p, k) => `<span style="--k:${k}">${pet(p)}</span>`).join(''), dark = `<span class="skrow">${[1, 3, 0, 5, 7].map((p) => pet(p)).join('')}</span>`;
  return document.documentElement.id === 'mystery'
    ? `<div class="seek" role="status"><div class="skbox" aria-hidden="true">${dark}<b class="sklens"><i>${dark}</i></b></div><p>${label}</p></div>`
    : `<div class="runner" role="status"><div class="lane" aria-hidden="true">${row}</div><div class="bar" aria-hidden="true"><i></i></div><p>${label}</p></div>`;
};
// The house at night: a lamp goes on in one window after another and shows who is there. me: the pet that stays out.
export const house = (me) => `<div class="house" aria-hidden="true">${ANIMALS.map((_, i) => i).filter((i) => i !== me).slice(0, 5).map((i, k) => `<i style="--k:${[0, 3, 1, 4, 2][k]}">${pet(i)}<em>${pet(i)}</em></i>`).join('')}</div>`;
// Copies text to the clipboard. Falls back to a hidden textarea where the async clipboard API is
// missing or refused (older browsers, some in-app browsers). Returns whether it worked.
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the old way */ }
  try {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch { return false; }
}
// Sharing: the message is copied to the clipboard straight away (the tap that opened this counts as the
// permission), then a sheet shows the message with "Share via…" (the phone's own share menu, where
// there is one) and "Copy message" to copy it again.
export async function shareSheet(text) {
  const native = typeof navigator.share === 'function';
  const note = (ok) => (ok ? '✓ Copied to your clipboard. Paste it anywhere.' : 'Could not copy automatically. Tap Copy message, or select the text below.');
  const copied = await copyText(text);
  const s = sheet(`<h2>Share result</h2>
    <p class="sub copynote ${copied ? 'ok' : ''}" id="cpn" role="status">${note(copied)}</p>
    <pre class="sharebox" tabindex="0">${esc(text)}</pre>
    <div class="acts">${native ? `<button class="btn" data-native>${ico(I.share, 'width="20" height="20" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"')}Share via…</button>` : ''}
      <button class="btn ${native ? 'ghost' : ''}" data-copy>Copy message</button><button class="btn ghost" data-close>Close</button></div>`);
  s.addEventListener('click', async (e) => {
    if (e.target.closest('[data-copy]')) {
      const ok = await copyText(text), n = $('#cpn', s);
      n.textContent = note(ok); n.classList.toggle('ok', ok); if (ok) toast('Copied to clipboard');
    }
    if (e.target.closest('[data-native]')) { try { await navigator.share({ text }); } catch { /* cancelled or unavailable; the message is already copied */ } }
  });
}

// The sun/moon button on a home screen.
export function toggleTheme(b) {
  const next = darkNow() ? 'light' : 'dark', dark = next === 'dark';
  const swap = () => {
    localStorage.setItem('purr:theme', next); applyTheme(next);
    b.innerHTML = ico(dark ? I.sun : I.moon); b.title = dark ? 'Light theme' : 'Dark theme'; b.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  };
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
  // The new theme spreads from the button as a circle that grows to cover the screen (View Transitions API).
  const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(swap).ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
    { duration: 650, easing: 'cubic-bezier(.2, .8, .2, 1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
}

// First screen for a new player: pick a pet and a username, or sign back in with Google.
// `done(profile, back)` runs once there is a player; back is true for a returning one.
export function onboarding(be, { brand, title, lede }, done) {
  let avatar = 0, name = '', ok = false, seq = 0, dt;
  app.innerHTML = `<main class="screen onb">
    <div class="brand">${pet(0)}${brand}</div>
    <div><h1>${title}</h1></div>
    <p class="lede">${lede}</p>
    <div class="field"><label>Pick your pet</label><div class="avatars" id="av"></div></div>
    <div class="field"><label for="un">Choose a unique username</label>
      <div class="inp"><span class="at">@</span><input id="un" maxlength="16" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="whiskers_42"></div>
      <div class="hint" id="uh">3–16 letters, numbers or underscores.</div></div>
    <button class="btn block" id="go" disabled>Start playing</button>
    ${be.signIn ? '<button class="link" id="gsi">Already played? Sign in with Google</button>' : ''}
    ${be.mode === 'local' ? '<p class="demo-note">Demo mode: add your Firebase config in <b>js/firebase-config.js</b> to share usernames and leaderboards across devices.</p>' : ''}
  </main>`;
  const av = $('#av');
  const drawAv = () => { av.innerHTML = ANIMALS.map((c, i) => `<button class="avatar" aria-label="${c.n}" aria-pressed="${i === avatar}" data-i="${i}">${pet(i)}</button>`).join(''); };
  drawAv();
  av.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { avatar = +b.dataset.i; drawAv(); } });
  const hint = (t, c = '') => { const h = $('#uh'); h.textContent = t; h.className = 'hint ' + c; };
  $('#un').addEventListener('input', (e) => {
    name = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); e.target.value = name; ok = false; $('#go').disabled = true;
    clearTimeout(dt);
    if (!name) return hint('3–16 letters, numbers or underscores.');
    if (!USERNAME_RE.test(name)) return hint('Needs at least 3 characters.', 'bad');
    hint('Checking…');
    const mine = ++seq;
    dt = setTimeout(async () => {
      let free = false; try { free = await be.usernameAvailable(name); } catch { return hint('Could not check right now.', 'bad'); }
      if (mine !== seq) return;
      ok = free; hint(free ? `@${name} is yours to take.` : `@${name} is already taken.`, free ? 'ok' : 'bad'); $('#go').disabled = !free;
    }, 350);
  });
  $('#gsi')?.addEventListener('click', async () => {
    try {
      const p = await be.signIn();
      if (!p) return toast(NO_PLAYER, 6000);
      await done(p, true);
    } catch (e) { (e.inapp ? toast(IN_APP, 6000) : toast('Sign-in did not finish')); }
  });
  $('#go').addEventListener('click', async () => {
    if (!ok) return; $('#go').disabled = true;
    let p; try { p = await be.createProfile(name, avatar); }
    catch { return hint('Someone just grabbed that name. Try another.', 'bad'); }
    done(p, false);
  });
}

// How to play, one slide at a time in a tall sheet: slides = [{ t: title, p: text, art }]. `key` remembers that it was seen.
// The right half goes on and the left half goes back. The halves are real buttons, so keys and screen readers can use them.
export function slides(list, key, onClose) {
  if ($('.howto')) return;
  let i = 0;
  const el = sheet('<div class="hbody"><button type="button" class="tap" data-step="-1" aria-label="Previous"></button><button type="button" class="tap" data-step="1" aria-label="Next"></button><div class="hin" aria-live="polite"></div></div>', () => { ls.set(key, 1); onClose?.(); });
  el.classList.add('howto'); el.firstElementChild.setAttribute('aria-label', 'How to play');
  const [back, next] = $$('.tap', el);
  const draw = () => {
    const s = list[i], last = i === list.length - 1;
    back.disabled = !i; next.disabled = last;
    $('.hin', el).innerHTML = `${last ? '' : '<button class="skip" data-close>Skip</button>'}
      <div class="hslide"><div class="art">${s.art()}</div><h2>${s.t}</h2><p>${s.p}</p></div>
      <div class="dots">${list.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="hfoot">${last ? '<button class="btn block" data-close>Let’s play</button>' : i ? '' : 'Tap the right side to go on, the left side to go back.'}</div>`;
    el.firstElementChild.scrollTop = 0;
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) { i += +b.dataset.step; draw(); } });
  draw();
}
