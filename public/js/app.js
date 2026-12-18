import { getPuzzle, configFor, DIFFS, levelFor, dateKey, parseKey, addDays, scoreFor, scoreParts, fmtTime } from './puzzle.js';
import { ANIMALS, pet, mountSprite } from './pets.js';
import { seasonFor, greeting, applySeason, activeSeason, celebrate } from './season.js';
import { nextHint, applyHint, unitCells } from './hints.js';
import { createBackend, USERNAME_RE, ls } from './backend.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;
const I = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v4M8 21h8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  adduser: '<circle cx="10" cy="8" r="4"/><path d="M2 21c1-4 4-6 8-6M18 8v6M15 11h6"/>',
  friends: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c.8-3.5 3.5-5 7-5s6.2 1.5 7 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.5c2.8 0 4.5 1.3 5 4"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4l13 8-13 8z"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  eraser: '<path d="M20 20H9L4 15a2 2 0 0 1 0-3l8-8a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-7 8"/><path d="M7 11l6 6"/>',
  pencil: '<path d="M4 20l1-5L16 4a2.1 2.1 0 0 1 3 3L8 18z"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  flame: '<path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z"/>',
  star: '<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.5 5.7 21l1.5-7L2 9.3l7-.8z"/>',
};

// ---------------- state ----------------
const S = {
  be: null, me: null, tab: 'home', today: dateKey(),
  set: { piece: 0, ...(ls.get('purr:settings', {})) },
  rank: { mode: 'level', date: dateKey(), tab: 'level', diff: 'easy' },
};
let G = null, timer = null;
const inGame = () => !!G || nav.layers.some((l) => l.kind === 'game'); // true while a puzzle is loading too
const hist = () => ls.get('purr:hist:' + (S.me?.uid || ''), {});
const saveHist = (h) => ls.set('purr:hist:' + (S.me?.uid || ''), h);
const NO_PLAYER = 'That Google account is not linked to a player. Only players who linked Google before clearing data can restore.';
const IN_APP = 'Google sign-in does not work in this app. Open petdoku101.web.app in Chrome or Safari.';
// Link this player to Google. `done` runs after a plain link; a Google account that already has a player switches to it.
async function linkGoogle(done) {
  try { await S.be.link(); toast('Progress saved to your Google account'); done(); }
  catch (err) {
    if (err.inapp) return toast(IN_APP, 6000);
    if (!err.exists) return toast('Sign-in did not finish');
    if (!confirm('That Google account already has a Petdoku player. Switch to it? Progress on this browser will not carry over.')) return;
    try { const p = await S.be.signIn(); if (p) { S.me = p; await restoreHist(); go('home'); } else toast(NO_PLAYER, 6000); } catch { toast('Sign-in did not finish'); }
  }
}
// Until this date (the player's local date) the result sheet asks players who have not linked Google to do so.
const SAVE_PROMO_END = '2026-12-09';
// After a Google sign-in on a fresh browser: rebuild the local results history from the player's ranked results.
async function restoreHist() {
  try {
    const h = hist();
    for (const { date, game, rec } of await S.be.history()) { const d = (h[date] ||= {}); d[game] ||= rec; }
    saveHist(h);
  } catch { toast('Signed in, but past results could not be loaded'); }
}
// Send one ranked result. `sent` on the history record stops it being sent again.
const inFlight = new Set(); // so resend leaves alone a result that is being sent right now
async function send(date, game, rec) {
  const mark = () => { const h = hist(); if (h[date]?.[game]) { h[date][game].sent = true; saveHist(h); } };
  const { level, diff, score, sortKey, adj, ms, mistakes, hints, stars } = rec;
  inFlight.add(`${date}_${game}`);
  try {
    S.me = await S.be.submit(`${date}_${game}`, { mode: game === 'time' ? 'time' : 'level', date, level, ...(diff ? { diff } : {}), score, sortKey, adj, ms, mistakes, hints, stars, avatar: S.me.avatar || 0, at: Date.now() });
  } catch (e) { if (e.message === 'already') mark(); throw e; }
  finally { inFlight.delete(`${date}_${game}`); }
  mark();
  rankSeen.clear(); // a saved list would be missing this result
}
// Results that never reached the server (offline, app closed too soon, a rejected write) are sent again.
// The rules accept only about a day either side of the server's date, so older ones cannot be recovered.
let resending = null;
function resend() {
  return (resending ||= (async () => {
    let added = 0;
    for (const date of [-2, -1, 0].map((n) => addDays(S.today, n))) { // oldest first, so the streak builds in order
      for (const [game, rec] of Object.entries(hist()[date] || {})) {
        if (rec.practice || rec.sent || game === 'level' || inFlight.has(`${date}_${game}`)) continue;
        try { await send(date, game, rec); added++; } catch (e) { if (e.message !== 'already') console.warn('Result not sent', date, game, e); }
      }
    }
    if (!added) return;
    toast(`${added} missing ${added === 1 ? 'result' : 'results'} added to the leaderboard`, 5000);
    if (!inGame() && !$('.scrim') && !$('.howto')) go(S.tab);
  })().finally(() => { resending = null; }));
}
const LIVES = 3;
const hearts = (left) => `<div class="lives" aria-label="${left} of ${LIVES} lives left">${[...Array(LIVES)].map((_, k) => `<i class="${k < left ? 'on' : ''}">♥</i>`).join('')}</div>`;
// small inline hearts (leaderboard rows): lives left after `mistakes` wrong guesses
const heartsLeft = (mistakes) => { const left = Math.max(0, LIVES - (mistakes || 0)); return `<span class="hl" role="img" aria-label="${left} of ${LIVES} lives left">${[...Array(LIVES)].map((_, k) => `<i class="${k < left ? 'on' : ''}">♥</i>`).join('')}</span>`; };
// Score Attack has three levels a day (easy, moderate, hard); each is its own game with its own saved
// state, result and leaderboard. `slot` names that game in storage keys and leaderboard ids.
const LEVELS = Object.keys(DIFFS);
const slot = (mode, diff) => (mode === 'level' ? 'level_' + diff : mode);
const lostKey = (mode, date, diff) => `purr:lost:${S.me.uid}:${slot(mode, diff)}:${date}`;
const gKey = (mode, date, diff) => `purr:g2:${S.me.uid}:${slot(mode, diff)}:${date}`;
// Before levels were selectable there was one Score Attack board a day with a fixed size. Those results
// (stored under plain "level", without a `diff`) count for the level closest to that day's old size.
const LEGACY_END = '2026-11-21';
const legacyDiff = (date) => { const s = configFor('level', levelFor(date)).size; return s <= 6 ? 'easy' : s <= 8 ? 'moderate' : 'hard'; };
const recOf = (date, mode, diff, H = hist()) => {
  const h = H[date] || {};
  if (mode !== 'level') return h[mode];
  return h['level_' + diff] || (h.level && (h.level.diff || legacyDiff(date)) === diff ? h.level : undefined);
};
const lostOf = (mode, date, diff) => {
  const l = ls.get(lostKey(mode, date, diff));
  if (l || mode !== 'level') return l;
  const old = ls.get(`purr:lost:${S.me.uid}:level:${date}`);
  return old && (old.diff || legacyDiff(date)) === diff ? old : null;
};
const anyLevel = (date, H) => LEVELS.some((k) => recOf(date, 'level', k, H));
// Board of a Score Attack level. `rec` (a result, lost marker or leaderboard entry) without a `diff` is an old one.
const lvlCfg = (date, diff, rec) => (rec && !rec.diff ? { ...configFor('level', levelFor(date)), name: DIFFS[diff].name } : configFor('level', levelFor(date), diff));
const lvlTag = (c) => `<em class="lvt old">old ${c.size}×${c.size} board</em>`; // marks an old-size result in a leaderboard row
const lvlName = (c) => `${c.name} ${c.size}×${c.size}`;
// Ranked list for one game. Old Score Attack results are merged into the level they count for.
async function boardFor(date, mode, diff) {
  const legacy = mode === 'level' && date <= LEGACY_END && legacyDiff(date) === diff;
  const [list, old] = await Promise.all([S.be.board(`${date}_${slot(mode, diff)}`), legacy ? S.be.board(`${date}_level`) : []]);
  if (!old.length) return list;
  const seen = new Set(list.map((u) => u.uid));
  return [...list, ...old.filter((u) => !seen.has(u.uid))].sort((x, y) => x.sortKey - y.sortKey);
}
const fmtDate = (k, o = { weekday: 'short', day: 'numeric', month: 'short' }) => parseKey(k).toLocaleDateString(undefined, o);

let toastT;
function toast(msg, ms = 2200) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* unsupported */ } };

// Back gesture / back button: every screen layer on top of the base page (a game, a non-home tab, a sheet,
// the how-to) owns one slot. While any layer is open there is exactly one extra history entry, so "back"
// closes the top layer instead of leaving the app; with no layer open, back behaves normally.
const nav = { layers: [], armed: false, pending: false };
function syncHistory() {
  if (nav.pending) return;
  const want = nav.layers.length > 0;
  if (want && !nav.armed) { history.pushState({ pd: 1 }, ''); nav.armed = true; }
  else if (!want && nav.armed) { nav.pending = true; nav.armed = false; history.back(); }
}
function addLayer(close, kind = 'sheet') { const l = { close, kind }; nav.layers.push(l); syncHistory(); return l; }
function removeLayer(l) { const k = nav.layers.indexOf(l); if (k >= 0) nav.layers.splice(k, 1); syncHistory(); }
function dropKind(kind) { nav.layers = nav.layers.filter((l) => l.kind !== kind); syncHistory(); }
window.addEventListener('popstate', () => {
  if (nav.pending) { nav.pending = false; syncHistory(); return; }
  nav.armed = false;                 // the user stepped back onto the base entry
  const l = nav.layers.pop();
  l?.close();
  syncHistory();                     // re-arm if layers remain
});

function sheet(html, onClose) {
  const el = document.createElement('div');
  el.className = 'scrim';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) el.remove(); });
  const layer = addLayer(() => el.remove());
  const drop = el.remove.bind(el); let gone = false;
  el.remove = () => { if (gone) return; gone = true; drop(); removeLayer(layer); onClose?.(); };
  document.body.append(el);
  return el;
}

// Christmas / New Year look by today's date (season.js). Add ?season=christmas, newyear or off to the
// address to preview one on any day.
const SEASON_PREVIEW = new URLSearchParams(location.search).get('season');
const refreshSeason = () => applySeason(SEASON_PREVIEW || seasonFor(S.today));

// ---------------- boot ----------------
async function boot() {
  mountSprite();
  refreshSeason();
  app.innerHTML = `<div class="loader">${pet(0)}</div>`;
  S.be = await createBackend();
  try { S.me = await S.be.init(); } catch (e) {
    console.error(e);
    const code = e.code || e.message || '';
    const msg = /admin-restricted|operation-not-allowed/.test(code)
      ? 'Anonymous sign-in is turned off for this Firebase project. In the Firebase console open <b>Authentication → Sign-in method</b> and enable <b>Anonymous</b>, then retry.'
      : /firestore-unavailable|unavailable|permission-denied/.test(code)
        ? 'Sign-in works, but Firestore isn’t ready. In the Firebase console open <b>Firestore Database → Create database</b>, then run <b>firebase deploy --only firestore</b> to publish the rules, and retry.'
        : 'We couldn’t reach the game server. Check your connection and retry.';
    app.innerHTML = `<main class="screen onb"><div class="brand">${pet(0)}Petdoku</div><h1>Can’t connect yet</h1>
      <p class="lede">${msg}</p>
      <button class="btn block" onclick="location.reload()">Retry</button></main>`;
    return;
  }
  if (S.be.back === 'in' && S.me) await restoreHist(); // back from a Google redirect sign-in
  S.me ? go('home') : onboarding();
  if (S.be.back === 'link') toast('Progress saved to your Google account');
  else if (S.be.back === 'in' && !S.me) toast(NO_PLAYER, 6000);
  if (S.me) resend();
  addEventListener('online', () => { if (S.me) resend(); });
  // Leaving the app does not stop the clock (only the player does). Save on the way out, because the phone
  // may close a background page, and catch the display up on the way back.
  document.addEventListener('visibilitychange', () => {
    S.today = dateKey();
    refreshSeason();
    if (!document.hidden && S.me) resend();
    if (document.hidden) persist();
    else if (G) tick();
    else if (!inGame() && S.me) go(S.tab);
  });
  setInterval(() => { const c = $('#cd'); if (c) c.textContent = untilMidnight(); }, 1000);
}
function untilMidnight() {
  const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  const s = Math.floor((m - n) / 1000), p = (x) => String(x).padStart(2, '0');
  if (dateKey() !== S.today) { S.today = dateKey(); refreshSeason(); if (!inGame() && S.me) go(S.tab); }
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

// ---------------- onboarding ----------------
function onboarding() {
  let avatar = 0, name = '', ok = false, seq = 0, dt;
  app.innerHTML = `<main class="screen onb">
    <div class="brand">${pet(0)}Petdoku</div>
    <div><h1>A new pet puzzle, every single day.</h1></div>
    <p class="lede">Everyone gets the same board. Solve it, share it, and climb the leaderboard.</p>
    <div class="field"><label>Pick your pet</label><div class="avatars" id="av"></div></div>
    <div class="field"><label for="un">Choose a unique username</label>
      <div class="inp"><span class="at">@</span><input id="un" maxlength="16" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="whiskers_42"></div>
      <div class="hint" id="uh">3–16 letters, numbers or underscores.</div></div>
    <button class="btn block" id="go" disabled>Start playing</button>
    ${S.be.signIn ? '<button class="link" id="gsi">Already played? Sign in with Google</button>' : ''}
    ${S.be.mode === 'local' ? '<p class="demo-note">Demo mode: add your Firebase config in <b>js/firebase-config.js</b> to share usernames and leaderboards across devices.</p>' : ''}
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
      let free = false; try { free = await S.be.usernameAvailable(name); } catch { return hint('Could not check right now.', 'bad'); }
      if (mine !== seq) return;
      ok = free; hint(free ? `@${name} is yours to take.` : `@${name} is already taken.`, free ? 'ok' : 'bad'); $('#go').disabled = !free;
    }, 350);
  });
  $('#gsi')?.addEventListener('click', async () => {
    try {
      const p = await S.be.signIn();
      if (!p) return toast(NO_PLAYER, 6000);
      S.me = p; await restoreHist(); go('home');
    } catch (e) { (e.inapp ? toast(IN_APP, 6000) : toast('Sign-in did not finish')); }
  });
  $('#go').addEventListener('click', async () => {
    if (!ok) return; $('#go').disabled = true;
    try { S.me = await S.be.createProfile(name, avatar); go('home'); }
    catch { hint('Someone just grabbed that name. Try another.', 'bad'); }
  });
}

// ---------------- shell + tabs ----------------
function go(tab) {
  stopTimer(); G = null; S.tab = tab; S.today = dateKey();
  refreshSeason(); document.body.classList.remove('playing');
  $$('.burst').forEach((e) => e.remove()); // a solve shower must not follow the player off the board
  dropKind('game'); dropKind('hint');
  if (tab === 'home') dropKind('tab'); else if (!nav.layers.some((l) => l.kind === 'tab')) addLayer(() => go('home'), 'tab');
  const view = { home, cal, ranks, friends, me }[tab]();
  app.innerHTML = `<main class="screen">${view.html}</main>
    <nav class="nav" aria-label="Main">${[['home', 'Play', I.home], ['cal', 'Calendar', I.cal], ['ranks', 'Ranks', I.trophy], ['friends', 'Friends', I.friends], ['me', 'Me', I.user]]
      .map(([k, l, d]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${ico(d)}${l}</button>`).join('')}</nav>`;
  $('.nav').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
  window.scrollTo(0, 0);
  view.bind?.($('.screen'));
  if (S.reqs) setBadge(S.reqs); // keep the number across redraws
  refreshReqs();
  if (tab === 'home' && !ls.get('purr:seenHowTo')) howTo();
}

// ---------------- home ----------------
function home() {
  const t = S.today, lv = levelFor(t), H = hist(), h = H[t] || {};
  const tc = configFor('time', lv, undefined, t);
  const shareBtn = (mode, label) => `<span class="cshare" role="button" tabindex="0" data-share-mode="${mode}" aria-label="Share ${label} result">${ico(I.share, 'width="20" height="20" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"')}</span>`;
  // Score Attack: three levels, each played once a day
  const L = LEVELS.map((k) => { const d = recOf(t, 'level', k, H), lost = !d && lostOf('level', t, k); return { d, lost, saved: !d && !lost && ls.get(gKey('level', t, k)) }; });
  const done = L.filter((x) => x.d).length, out = L.filter((x) => x.lost).length, pts = L.reduce((s, x) => s + (x.d ? x.d.score : 0), 0);
  const lgo = done + out === LEVELS.length && !done ? 'Out of lives' : done || out ? `${done} of ${LEVELS.length} solved` : L.some((x) => x.saved) ? 'Resume' : 'Play';
  const levelCard = `<button class="mode level ${done === LEVELS.length ? 'done' : ''} ${done || out ? 'has-share' : ''}" data-play="level">
      <span class="tag">Today · ${LEVELS.length} levels</span><h2>Score Attack</h2><p>Highest score wins.</p>
      <div class="pile">${pet(5)}${pet(0)}${pet(7)}</div>
      <span class="go">${lgo} ${ico(done === LEVELS.length ? I.star : I.play, 'width="14" height="14" fill="currentColor"')}</span>
      ${done ? `<span class="score">${pts} pts</span>` : ''}
      ${done || out ? shareBtn('level', 'Score Attack') : ''}</button>`;
  const d = h.time, lost = !d && ls.get(lostKey('time', t)), saved = !d && ls.get(gKey('time', t));
  const timeCard = `<button class="mode time ${d ? 'done' : ''} ${d || lost ? 'has-share' : ''}" data-play="time">
      <span class="tag">Today · ${tc.size}×${tc.size}</span><h2>Time Attack</h2><p>Fastest time wins.</p>
      <div class="pile">${pet(0)}${pet(3)}${pet(8)}</div>
      <span class="go">${d ? 'Solved' : lost ? 'Out of lives' : saved ? 'Resume' : 'Play'} ${ico(d ? I.star : I.play, 'width="14" height="14" fill="currentColor"')}</span>
      ${d ? `<span class="score">${fmtTime(d.adj)}</span>` : ''}
      ${d || lost ? shareBtn('time', 'Time Attack') : ''}</button>`;
  const days = [...Array(7)].map((_, i) => addDays(t, i - 6));
  return {
    html: `<div class="top"><div class="brand">${pet(0)}Petdoku</div>
        <div class="chips"><span class="chip" title="Day streak">${ico(I.flame)}${S.me.streak || 0}</span></div></div>
      <div class="hello"><small>${fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' })} · Puzzle ${lv} of 365</small><h1>Hi, @${esc(S.me.username)}</h1>${activeSeason() ? `<p class="greet">${greeting(activeSeason(), t)}</p>` : ''}</div>
      <div class="cards">${levelCard}${timeCard}</div>
      <div class="sec"><h3>This week</h3><span>${S.me.totalPoints || 0} pts all-time</span></div>
      <div class="week">${days.map((d) => `<div class="wd ${d === t ? 'today' : ''}">${fmtDate(d, { weekday: 'short' })}<b>${parseKey(d).getDate()}</b><i><em class="l ${anyLevel(d, H) ? 'on' : ''}"></em><em class="t ${H[d]?.time ? 'on' : ''}"></em></i></div>`).join('')}</div>
      <p class="next">Next puzzle in <b id="cd">${untilMidnight()}</b></p>
      <footer class="more">Like Petdoku? <a href="https://navs-app-studio.web.app/" target="_blank" rel="noopener">More apps from the developer</a></footer>`,
    bind(el) {
      el.addEventListener('keydown', (e) => { // the share control sits inside the card button, so give it its own keys
        const sh = e.target.closest?.('[data-share-mode]');
        if (sh && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); share(t, sh.dataset.shareMode); }
      });
      el.addEventListener('click', (e) => {
        const sh = e.target.closest('[data-share-mode]'); if (sh) return share(t, sh.dataset.shareMode);
        const p = e.target.closest('[data-play]'); if (p) return open(p.dataset.play, t);
      });
    },
  };
}

// Opens one game: its result if solved, the out-of-lives sheet if lost, otherwise the board.
// Score Attack without a level opens the level list first.
function open(mode, date, diff) {
  if (mode === 'level' && !diff) return pickLevel(date);
  const d = recOf(date, mode, diff);
  if (d) return resultSheet(mode, date, d, true, diff);
  if (lostOf(mode, date, diff)) return gameOverSheet(mode, date, true, false, diff);
  startGame(mode, date, diff);
}

// Score Attack level list: all three can be played each day, each with its own result and leaderboard.
function pickLevel(date) {
  const H = hist();
  const row = (k) => {
    const c = DIFFS[k], d = recOf(date, 'level', k, H), lost = !d && lostOf('level', date, k), saved = !d && !lost && ls.get(gKey('level', date, k)), lc = lvlCfg(date, k, d || lost);
    return `<button class="lvl ${k} ${d ? 'done' : ''}" data-lv="${k}"><b>${c.name}</b><span>${lc.size}×${lc.size} board</span><em>${d ? '★ ' + d.score + ' pts' : lost ? 'Out of lives' : saved ? 'Resume' : 'Play · from ' + c.base + ' pts'}</em></button>`;
  };
  const s = sheet(`<h2>Choose a level</h2>
    <p class="sub">Score Attack · Puzzle ${levelFor(date)} · ${fmtDate(date)}${date !== S.today ? ' · practice' : ''}</p>
    <div class="pick">${LEVELS.map(row).join('')}</div>
    <p class="sub" style="margin-top:14px">Play all three every day. Each level has its own leaderboard, and harder boards start with more points.</p>`);
  s.addEventListener('click', (e) => { const b = e.target.closest('[data-lv]'); if (b) { s.remove(); open('level', date, b.dataset.lv); } });
}

// ---------------- calendar ----------------
const CAL_START = [2026, 10]; // November 2026 (month is 0-based)
function cal() {
  const H = hist(), ty = parseKey(S.today).getFullYear();
  let out = '';
  for (let y = CAL_START[0]; y <= Math.max(CAL_START[0], ty); y++) for (let m = y === CAL_START[0] ? CAL_START[1] : 0; m < 12; m++) {
    const n = new Date(y, m + 1, 0).getDate(), off = (new Date(y, m, 1).getDay() + 6) % 7;
    let cells = '<span></span>'.repeat(off);
    for (let d = 1; d <= n; d++) {
      const k = dateKey(new Date(y, m, d)), r = H[k] || {};
      cells += `<button class="day ${k === S.today ? 'today' : ''} ${k > S.today ? 'future' : ''} ${anyLevel(k, H) && r.time ? 'full' : ''}" data-d="${k}" aria-label="${fmtDate(k)}">${d}<i><em class="l ${anyLevel(k, H) ? 'on' : ''}"></em><em class="t ${r.time ? 'on' : ''}"></em></i></button>`;
    }
    const done = Object.keys(H).filter((k) => k.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`)).length;
    out += `<section class="month"><h3>${new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}<span>${done} of ${n} days played</span></h3><div class="mgrid">${cells}</div></section>`;
  }
  return {
    html: `<h1 class="title">Calendar</h1><p class="sub">A new puzzle every day since 1 November 2026. Tap a past day to practise it.</p>
      <div class="legend"><span><em style="background:var(--accent)"></em>Score Attack</span><span><em style="background:var(--sage)"></em>Time Attack</span></div>${out}`,
    bind(el) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-d]'); if (!b) return;
        const k = b.dataset.d, lv = levelFor(k), HH = hist(), r = HH[k] || {}, past = k < S.today, nl = LEVELS.filter((x) => recOf(k, 'level', x, HH)).length;
        const row = (mode) => (mode === 'level'
          ? `<button class="btn ${nl === LEVELS.length ? 'ghost' : ''}" data-m="level">Score Attack · ${nl ? nl + ' of ' + LEVELS.length + ' solved' : LEVELS.length + ' levels'}</button>`
          : `<button class="btn ${r.time ? 'ghost' : ''}" data-m="time">Time Attack · ${configFor('time', lv, undefined, k).size}×${configFor('time', lv, undefined, k).size}${r.time ? ' · view' : ''}</button>`);
        const s = sheet(`<h2>${fmtDate(k, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <p class="sub">Puzzle ${lv} of 365${past ? ' · practice run, not ranked' : ''}</p>
          <div class="pick">${row('level')}${row('time')}</div>`);
        s.addEventListener('click', (ev) => { const m = ev.target.closest('[data-m]'); if (m) { s.remove(); open(m.dataset.m, k); } });
      });
    },
  };
}

// ---------------- ranks ----------------
// Loading state for a leaderboard: pets hopping across a lane above an indeterminate progress bar.
const runner = (label = 'Fetching scores…') => `<div class="runner" role="status"><div class="lane" aria-hidden="true">${[0, 3, 2, 5].map((p, k) => `<span style="--k:${k}">${pet(p)}</span>`).join('')}</div><div class="bar" aria-hidden="true"><i></i></div><p>${label}</p></div>`;
// Who is already a friend, or has a pending request either way, for the badge inside an opened leaderboard row. Read once a minute at most.
let frs = null;
async function loadFr() {
  if (frs && Date.now() - frs.at < 60000) return frs;
  const ids = (p) => p.then((l) => new Set(l.map((u) => u.uid)), () => new Set());
  const [f, o, i] = await Promise.all([ids(S.be.friends()), ids(S.be.sent()), ids(S.be.requests())]);
  return (frs = { f, o, i, at: Date.now() });
}
// Friend pill or a small add-friend button at the top of an opened score breakdown.
async function fillFr(calc, u, mine) {
  if (u.uid === mine || !calc) return;
  const st = await loadFr();
  if (!calc.isConnected) return;
  $('.cfr', calc)?.remove();
  const body = st.f.has(u.uid) ? '<span class="fpill">Friend</span>'
    : st.o.has(u.uid) ? '<span class="fpill wait">Requested</span>'
    : st.i.has(u.uid) ? `<button type="button" class="fpill ask" data-fr="acc">${ico(I.adduser)}Accept request</button>`
    : `<button type="button" class="addfr" data-fr="add" aria-label="Send a friend request to @${esc(u.username)}" title="Send friend request">${ico(I.adduser)}</button>`;
  calc.insertAdjacentHTML('afterbegin', `<div class="cfr">${body}</div>`);
}
const rankSeen = new Map(); // lists already fetched this visit, shown at once while a fresh copy loads
function ranks() {
  const R = S.rank;
  return {
    html: `<h1 class="title">Leaderboard</h1>
      <div class="filt" role="tablist" aria-label="Leaderboard">${[...LEVELS.map((k) => [k, DIFFS[k].name]), ['time', 'Time'], ['season', 'All-time']].map(([k, l]) => `<button role="tab" class="${k}" data-f="${k}" aria-selected="${(R.tab === 'level' ? R.diff : R.tab) === k}">${l}</button>`).join('')}</div>
      <div id="db"></div><div class="rows" id="rows"></div>`,
    bind(el) {
      const load = async () => {
        const db = $('#db'), rows = $('#rows'), mine = S.me.uid, token = (load.t = (load.t || 0) + 1);
        if (R.tab === 'season') db.innerHTML = '<p class="sub">Total points from every ranked puzzle.</p>';
        else {
          // Three ways to move: arrows (one day), the day strip (recent days, swipe sideways), and the
          // date button, which opens a month calendar for anything older.
          const min = rankMin(); if (R.date < min) R.date = min; if (R.date > S.today) R.date = S.today;
          const end = addDays(R.date, 30) < S.today ? addDays(R.date, 30) : S.today;
          let start = addDays(end, -59); if (start < min) start = min;
          const cfg = R.tab === 'level' ? configFor('level', levelFor(R.date), R.diff) : configFor('time', levelFor(R.date), undefined, R.date); // the board this list is for
          let chips = '';
          for (let k = start; k <= end; k = addDays(k, 1)) {
            const dt = parseKey(k);
            chips += `<button class="dchip ${k === S.today ? 'today' : ''}" data-day="${k}" aria-pressed="${k === R.date}" aria-label="${fmtDate(k)}"><small>${dt.getDate() === 1 || k === start ? fmtDate(k, { month: 'short' }) : fmtDate(k, { weekday: 'short' })}</small><b>${dt.getDate()}</b></button>`;
          }
          db.innerHTML = `<div class="datebar"><button class="iconbtn" data-dd="-1" aria-label="Previous day" ${R.date <= min ? 'disabled' : ''}>${ico(I.back)}</button>
            <button class="dpick" data-pick aria-label="Pick a date"><b>${ico(I.cal)}${R.date === S.today ? 'Today' : fmtDate(R.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b><small>Puzzle ${levelFor(R.date)} · ${R.tab === 'level' ? cfg.name + ' ' : ''}${cfg.size}×${cfg.size} · ${R.tab === 'level' ? 'by score' : 'by time'}</small></button>
            <button class="iconbtn" data-dd="1" aria-label="Next day" ${R.date >= S.today ? 'disabled' : ''}>${ico(I.fwd)}</button></div>

            <div class="dstrip" id="ds">${chips}</div>`;
          const ds = $('#ds'), on = $('[aria-pressed="true"]', ds);
          if (on) ds.scrollLeft = on.offsetLeft - (ds.clientWidth - on.offsetWidth) / 2;
        }
        const { tab, date, diff } = R; // the board these rows belong to
        const draw = (list, pts) => {
          if (!list.length) { rows.innerHTML = `<div class="empty">${pet(4)}<p>No one has finished yet.<br>Be the first on the board.</p></div>`; return; }
          rows.innerHTML = list.map((u, i) => {
            const val = tab === 'season' ? `${u.totalPoints}` : tab === 'level' ? `${u.score}` : fmtTime(u.adj);
            const sub = tab === 'season' ? `${u.solved || 0} solved · ${u.streak || 0} day streak` : tab === 'level' ? `${u.diff ? '' : lvlTag(lvlCfg(date, diff, u))}${fmtTime(u.ms)} · ${heartsLeft(u.mistakes)}${u.hints ? ` · ${u.hints} ${u.hints === 1 ? 'hint' : 'hints'}` : ''}` : `${heartsLeft(u.mistakes)} · ${u.hints || 0} ${u.hints === 1 ? 'hint' : 'hints'}`;
            const tag = tab === 'season' ? 'div' : 'button'; // a single game can be opened to show how it was scored
            return `<${tag} class="row ${u.uid === mine ? 'me' : ''}" ${tag === 'button' ? `type="button" data-row="${i}" aria-expanded="false"` : ''} style="animation-delay:${Math.min(i, 7) * 30}ms"><span class="rk">${i + 1}</span>${pet(u.avatar || 0)}<span class="nm">@${esc(u.username)}${pts[u.uid] != null ? `<em class="lvc">Lv ${levelOf(pts[u.uid])}</em>` : ''}<small>${sub}</small></span><span class="val">${val}</span></${tag}>`;
          }).join('');
          load.user = (i) => list[i];
          load.calc = (i) => calcHtml(tab, tab === 'level' ? lvlCfg(date, diff, list[i]) : null, list[i]);
        };
        // Level tags arrive after the rows; add them in place so an open breakdown stays open.
        const tagLevels = (list, pts) => $$('.row .nm', rows).forEach((nm, i) => {
          const xp = pts[list[i].uid];
          if (xp == null) return;
          let em = $('.lvc', nm);
          if (!em) { em = document.createElement('em'); em.className = 'lvc'; $('small', nm).before(em); }
          em.textContent = `Lv ${levelOf(xp)}`;
        });
        const key = tab === 'season' ? tab : `${tab}|${date}|${tab === 'level' ? diff : ''}`;
        const had = rankSeen.get(key);
        let wait;
        if (had) draw(had.list, had.pts);
        // show the loader only if the scores take a moment, so a fast answer doesn't flash it
        else wait = setTimeout(() => { if (token === load.t) rows.innerHTML = runner(); }, 150);
        let list;
        try { list = tab === 'season' ? await S.be.season() : await boardFor(date, tab, diff); }
        catch (e) { clearTimeout(wait); console.error(e); if (token === load.t && !had) rows.innerHTML = `<div class="empty">Could not load the board.</div>`; return; }
        clearTimeout(wait);
        if (token !== load.t) return;
        const known = tab === 'season' ? Object.fromEntries(list.map((u) => [u.uid, u.totalPoints])) : had?.pts || {};
        if (!had || JSON.stringify(list) !== JSON.stringify(had.list)) draw(list, known);
        rankSeen.set(key, { list, pts: known });
        if (tab === 'season' || !list.length) return;
        const pts = await S.be.points(list.map((u) => u.uid)).catch(() => null);
        if (!pts) return;
        rankSeen.set(key, { list, pts });
        if (token === load.t) tagLevels(list, pts);
      };
      el.addEventListener('click', (e) => {
        const fr = e.target.closest('[data-fr]');
        if (fr) { // send or accept a friend request for the player whose breakdown is open
          const calc = fr.closest('.calc'), u = load.user(+calc.previousElementSibling.dataset.row);
          fr.disabled = true;
          (fr.dataset.fr === 'acc' ? S.be.acceptRequest(u.uid) : S.be.sendRequest(u)).then(() => {
            if (frs) { if (fr.dataset.fr === 'acc') { frs.i.delete(u.uid); frs.f.add(u.uid); } else frs.o.add(u.uid); }
            toast(fr.dataset.fr === 'acc' ? `You and @${u.username} are now friends` : `Request sent to @${u.username}`);
            if (fr.dataset.fr === 'acc') refreshReqs(true);
            fillFr(calc, u, S.me.uid);
          }, (err) => {
            if (err.message === 'pending') { frs?.o.add(u.uid); return fillFr(calc, u, S.me.uid); }
            console.error(err); fr.disabled = false; toast('Could not do that. Try again.');
          });
          return;
        }
        const row = e.target.closest('[data-row]');
        if (row) {
          const opening = row.getAttribute('aria-expanded') !== 'true';
          $$('.calc', el).forEach((c) => c.remove());
          $$('[data-row]', el).forEach((b) => b.setAttribute('aria-expanded', 'false'));
          if (opening) { row.setAttribute('aria-expanded', 'true'); row.insertAdjacentHTML('afterend', load.calc(+row.dataset.row)); fillFr(row.nextElementSibling, load.user(+row.dataset.row), S.me.uid); }
          return;
        }
        const d = e.target.closest('[data-dd]');
        const f = e.target.closest('[data-f]');
        if (f) { const k = f.dataset.f; if (DIFFS[k]) { R.tab = 'level'; R.diff = k; } else R.tab = k; $$('[data-f]', el).forEach((b) => b.setAttribute('aria-selected', b === f)); load(); }
        if (d && !d.disabled) { R.date = addDays(R.date, +d.dataset.dd); load(); }
        const day = e.target.closest('[data-day]');
        if (day && day.dataset.day !== R.date) { R.date = day.dataset.day; load(); }
        if (e.target.closest('[data-pick]')) pickDate(R.date, (k) => { R.date = k; load(); });
      });
      load();
    },
  };
}
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// First day that has a leaderboard (the calendar's first day; today if the app is opened before it).
function rankMin() { const k = dateKey(new Date(CAL_START[0], CAL_START[1], 1)); return k < S.today ? k : S.today; }
// Month calendar in a sheet for jumping straight to any past day's board.
function pickDate(sel, onPick) {
  const min = rankMin(), H = hist(), ym = (k) => k.slice(0, 7);
  let y = parseKey(sel).getFullYear(), m = parseKey(sel).getMonth();
  const dow = [...Array(7)].map((_, i) => `<span>${new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>`).join('');
  const s = sheet(`<h2>Pick a day</h2>
    <div class="datebar pk"><button class="iconbtn" data-pm="-1" aria-label="Previous month">${ico(I.back)}</button><b id="pkm"></b><button class="iconbtn" data-pm="1" aria-label="Next month">${ico(I.fwd)}</button></div>
    <div class="dow">${dow}</div><div class="mgrid" id="pkg"></div>
    <div class="legend"><span><em style="background:var(--accent)"></em>Score Attack played</span><span><em style="background:var(--sage)"></em>Time Attack played</span></div>
    <button class="btn ghost block" data-pk="${S.today}" style="margin-top:16px">Jump to today</button>`);
  const draw = () => {
    const n = new Date(y, m + 1, 0).getDate(), off = (new Date(y, m, 1).getDay() + 6) % 7, cur = dateKey(new Date(y, m, 1));
    let cells = '<span></span>'.repeat(off);
    for (let d = 1; d <= n; d++) {
      const k = dateKey(new Date(y, m, d)), r = H[k] || {};
      cells += `<button class="day ${k === S.today ? 'today' : ''} ${k > S.today || k < min ? 'future' : ''} ${k === sel ? 'sel' : ''}" data-pk="${k}" aria-label="${fmtDate(k)}">${d}<i><em class="l ${anyLevel(k, H) ? 'on' : ''}"></em><em class="t ${r.time ? 'on' : ''}"></em></i></button>`;
    }
    $('#pkg', s).innerHTML = cells;
    $('#pkm', s).textContent = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    $('[data-pm="-1"]', s).disabled = ym(cur) <= ym(min);
    $('[data-pm="1"]', s).disabled = ym(cur) >= ym(S.today);
  };
  s.addEventListener('click', (e) => {
    const pm = e.target.closest('[data-pm]'), d = e.target.closest('[data-pk]');
    if (pm && !pm.disabled) { m += +pm.dataset.pm; if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; } draw(); }
    if (d) { s.remove(); onPick(d.dataset.pk); }
  });
  draw();
}

// ---------------- friends ----------------
const MAX_FRIENDS = 50, H2H_DAYS = 30;
// Friend requests waiting for this player: shown as a number on the Friends tab. One small read, at most once a minute.
let reqAt = 0;
const setBadge = (n) => { S.reqs = n; $$('.nav [data-tab="friends"]').forEach((b) => { $('.dot', b)?.remove(); if (n) b.insertAdjacentHTML('beforeend', `<b class="dot" aria-label="${n} friend ${n === 1 ? 'request' : 'requests'}">${n}</b>`); }); };
async function refreshReqs(force) {
  if (!S.me || (!force && Date.now() - reqAt < 60000)) return;
  reqAt = Date.now();
  try { setBadge((await S.be.requests()).length); } catch { /* offline: keep the old count */ }
}
function friends() {
  return {
    html: `<h1 class="title">Friends</h1>
      <p class="sub">Send a request by username. When they accept, you can compare.</p>
      <form class="addf field" id="addf"><div class="inp"><span class="at">@</span><input id="fname" maxlength="16" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="their username" aria-label="Friend's username"></div><button class="btn" type="submit">Send</button><div class="sug" id="sug" role="listbox" aria-label="Matching usernames" hidden></div></form>
      <section class="fsec" aria-labelledby="h-f"><header class="fsh"><h2 id="h-f">Your friends</h2><span class="cnt" id="n-f">0</span></header><div class="rows" id="frows"></div></section>
      <section class="fsec" id="s-r" aria-labelledby="h-r" hidden><header class="fsh"><h2 id="h-r">Requests received</h2><span class="cnt" id="n-r">0</span></header><div class="rows" id="reqs"></div></section>
      <section class="fsec" id="s-s" aria-labelledby="h-s" hidden><header class="fsh"><h2 id="h-s">Requests sent</h2><span class="cnt" id="n-s">0</span></header><div class="rows" id="sentr"></div></section>`,
    bind(el) {
      const list = $('#frows', el), box = $('#reqs', el), sbox = $('#sentr', el);
      let token = 0, shown = [], incoming = [], outgoing = [];
      const load = async () => {
        const t = ++token, wait = setTimeout(() => { if (t === token && !shown.length) list.innerHTML = runner('Loading friends…'); }, 150);
        let fl;
        try { [fl, incoming, outgoing] = await Promise.all([S.be.friends(), S.be.requests().catch(() => incoming), S.be.sent().catch(() => outgoing)]); } catch (e) { console.error(e); clearTimeout(wait); if (t === token) list.innerHTML = '<div class="empty">Could not load your friends.</div>'; return; }
        clearTimeout(wait);
        if (t !== token) return;
        frs = null; reqAt = Date.now(); setBadge(incoming.length);
        const sec = (id, n) => { $('#s-' + id, el).hidden = !n; $('#n-' + id, el).textContent = n; };
        box.innerHTML = incoming.map((r, i) => `<div class="row req" style="animation-delay:${Math.min(i, 7) * 30}ms"><span></span>${pet(r.avatar)}<span class="nm">@${esc(r.username)}<small>wants to be friends</small></span><span class="acts"><button class="ib ok" data-acc="${i}" aria-label="Accept @${esc(r.username)}">${ico(I.check)}</button><button class="ib" data-dec="${i}" aria-label="Decline @${esc(r.username)}">${ico(I.close)}</button></span></div>`).join('');
        sec('r', incoming.length);
        sbox.innerHTML = outgoing.map((r, i) => `<div class="row req" style="animation-delay:${Math.min(i, 7) * 30}ms"><span></span>${pet(r.avatar)}<span class="nm">@${esc(r.username)}<small>Waiting for a reply · sent ${fmtDate(dateKey(new Date(r.at)), { day: 'numeric', month: 'short' })}</small></span><span class="acts"><button class="ib" data-cx="${i}" aria-label="Cancel request to @${esc(r.username)}">${ico(I.close)}</button></span></div>`).join('');
        sec('s', outgoing.length);
        $('#n-f', el).textContent = fl.length;
        // you and your friends, ranked by total points
        shown = [S.me, ...fl].sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
        list.innerHTML = fl.length ? shown.map((u, i) => {
          const mine = u.uid === S.me.uid, tag = mine ? 'div' : 'button';
          return `<${tag} class="row ${mine ? 'me' : ''}" ${mine ? '' : `type="button" data-f="${i}"`} style="animation-delay:${Math.min(i, 7) * 30}ms"><span class="rk">${i + 1}</span>${pet(u.avatar || 0)}<span class="nm">@${esc(u.username)}<em class="lvc">Lv ${levelOf(u.totalPoints)}</em><small>${u.streak || 0} day streak · ${(u.solved || 0).toLocaleString()} solved</small></span><span class="val">${(u.totalPoints || 0).toLocaleString()}</span></${tag}>`;
        }).join('') : `<div class="empty">${pet(1)}<p>No friends yet.<br>Send a request above and start a rivalry.</p></div>`;
      };
      // Suggestions while typing: usernames that start with the text, after a short pause.
      const sug = $('#sug', el), fname = $('#fname', el);
      let st = 0, sdone = 0;
      const hide = () => { st++; sug.hidden = true; sug.innerHTML = ''; };
      fname.addEventListener('input', () => {
        const q = fname.value.trim().toLowerCase().replace(/^@/, ''), t = ++st;
        if (!/^[a-z0-9_]{2,16}$/.test(q)) { sug.hidden = true; return; }
        clearTimeout(sdone);
        sdone = setTimeout(async () => {
          let found;
          try { found = (await S.be.searchUsers(q)).filter((u) => u.uid !== S.me.uid); } catch { return; }
          if (t !== st) return;
          const friend = new Set(shown.map((x) => x.uid));
          sug.innerHTML = found.length ? found.map((u) => `<button type="button" role="option" data-pick="${esc(u.username)}" ${friend.has(u.uid) || outgoing.some((r) => r.uid === u.uid) ? 'disabled' : ''}>${pet(u.avatar)}<span>@${esc(u.username)}<em class="lvc">Lv ${levelOf(u.totalPoints)}</em></span><small>${friend.has(u.uid) ? 'Friend' : incoming.some((r) => r.uid === u.uid) ? 'Accept' : outgoing.some((r) => r.uid === u.uid) ? 'Sent' : 'Send request'}</small></button>`).join('') : '<p class="none">No player with that name</p>';
          sug.hidden = false;
        }, 250);
      });
      sug.addEventListener('mousedown', (e) => e.preventDefault()); // keep the field focused while tapping a suggestion
      sug.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (!b || b.disabled) return; fname.value = b.dataset.pick; hide(); $('#addf', el).requestSubmit(); });
      fname.addEventListener('blur', () => setTimeout(hide, 150));
      const accept = async (r) => { await S.be.acceptRequest(r.uid); toast(`You and @${r.username} are now friends`); load(); };
      $('#addf', el).addEventListener('submit', async (e) => {
        e.preventDefault(); hide();
        const inp = $('#fname', el), name = inp.value.trim().toLowerCase().replace(/^@/, '');
        if (!USERNAME_RE.test(name)) return toast('Enter a username: 3 to 16 letters, numbers or _');
        if (name === S.me.username) return toast('That is you');
        if (shown.length > MAX_FRIENDS) return toast(`You can have up to ${MAX_FRIENDS} friends`);
        try {
          const u = await S.be.findUser(name);
          if (!u) return toast('No player with that username');
          if (shown.some((x) => x.uid === u.uid)) return toast(`@${u.username} is already a friend`);
          inp.value = '';
          const back = incoming.find((r) => r.uid === u.uid); // they already asked you: that is a yes
          if (back) return await accept(back);
          await S.be.sendRequest(u);
          toast(`Request sent to @${u.username}. They see it when they open Petdoku.`, 4000); load();
        } catch (err) {
          if (err.message === 'pending') return toast('You already sent that request');
          console.error(err); toast('Could not send the request. Try again.');
        }
      });
      box.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-acc]'), d = e.target.closest('[data-dec]');
        if (!a && !d) return;
        const r = incoming[+(a || d).dataset[a ? 'acc' : 'dec']];
        try { if (a) await accept(r); else { await S.be.declineRequest(r.uid); load(); } } catch (err) { console.error(err); toast('Could not do that. Try again.'); }
      });
      sbox.addEventListener('click', async (e) => {
        const c = e.target.closest('[data-cx]');
        if (!c) return;
        try { await S.be.cancelRequest(outgoing[+c.dataset.cx].uid); toast('Request cancelled'); hide(); load(); } catch (err) { console.error(err); toast('Could not cancel. Try again.'); }
      });
      list.addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) compare(shown[+b.dataset.f], load); });
      load();
    },
  };
}
// Both players' ranked results from the last H2H_DAYS days, matched board by board.
const GAMES = [['level_easy', 'Easy'], ['level_moderate', 'Moderate'], ['level_hard', 'Hard'], ['time', 'Time']];
function h2h(a, b, from) {
  const keep = (l) => l.filter((e) => e.date >= from && e.game !== 'level');
  const A = keep(a), B = keep(b), theirs = new Map(B.map((e) => [e.date + e.game, e]));
  const rounds = []; // boards both played, oldest first; r: 1 you won, -1 they won, 0 level
  let msA = 0, msB = 0;
  for (const e of A) {
    const f = theirs.get(e.date + e.game);
    if (!f) continue;
    msA += e.ms; msB += f.ms;
    rounds.push({ date: e.date, game: e.game, r: e.sortKey < f.sortKey ? 1 : e.sortKey > f.sortKey ? -1 : 0 });
  }
  rounds.sort((x, y) => (x.date + x.game < y.date + y.game ? -1 : 1));
  const n = rounds.length, count = (r, g) => rounds.filter((x) => x.r === r && (!g || x.game === g)).length;
  const avg = (l, f) => (l.length ? l.reduce((t, e) => t + f(e), 0) / l.length : null);
  const days = [...Array(14)].map((_, i) => addDays(S.today, i - 13));
  const perDay = (l) => days.map((d) => l.filter((e) => e.date === d).reduce((t, e) => t + e.score, 0));
  const side = (l, ms) => {
    const ys = perDay(l), best = Math.max(0, ...ys), real = l.filter((e) => e.ms > 0);
    return { pts: avg(l, (e) => e.score), ms: n ? ms / n : null, fast: real.length ? Math.min(...real.map((e) => e.ms)) : null, clean: avg(l, (e) => (e.mistakes ? 0 : 100)), nohint: avg(l, (e) => (e.hints ? 0 : 100)), hints: avg(l, (e) => e.hints), games: l.length, ys, best, bestAt: best ? days[ys.indexOf(best)] : null };
  };
  let run = { who: 0, len: 0 }; // who has won the latest boards in a row
  for (let i = rounds.length - 1; i >= 0 && rounds[i].r; i--) { if (run.len && rounds[i].r !== run.who) break; run = { who: rounds[i].r, len: run.len + 1 }; }
  return { rounds, n, you: count(1), them: count(-1), tie: count(0), run, days, byGame: GAMES.map(([g, l]) => ({ l, you: count(1, g), them: count(-1, g), tie: count(0, g) })), a: side(A, msA), b: side(B, msB) };
}
async function compare(f, changed) {
  const s = sheet(`<h2>Head to head</h2><div id="cmp">${runner('Comparing…')}</div>`);
  const box = $('#cmp', s);
  let mine, theirs;
  try { [mine, theirs] = await Promise.all([S.be.entriesOf(S.me.uid), S.be.entriesOf(f.uid)]); }
  catch (e) { console.error(e); box.innerHTML = '<div class="empty">Could not load the comparison.</div>'; return; }
  if (!s.isConnected) return;
  const r = h2h(mine, theirs, addDays(S.today, 1 - H2H_DAYS)), me = S.me, N = esc(f.username);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dir = (x, y, d) => (x == null || y == null || x === y ? 0 : (x > y) === (d > 0) ? 1 : 2); // 1: you ahead, 2: they are
  // ---- scoreboard rows
  const stats = [
    ['Points per game', r.a.pts, r.b.pts, 1, (v) => Math.round(v).toLocaleString()],
    ['Solve time, same boards', r.a.ms, r.b.ms, -1, fmtTime],
    ['Fastest solve', r.a.fast, r.b.fast, -1, fmtTime],
    ['Games without a wrong pet', r.a.clean, r.b.clean, 1, (v) => Math.round(v) + '%'],
    ['Hints per game', r.a.hints, r.b.hints, -1, (v) => v.toFixed(1)],
    ['Games played', r.a.games, r.b.games, 1, String],
    ['Day streak', me.streak || 0, f.streak, 1, String],
    ['Best streak', me.bestStreak || 0, f.bestStreak, 1, String],
    ['Level', levelOf(me.totalPoints), levelOf(f.totalPoints), 1, String],
  ];
  const wins = [0, 0, 0];
  stats.forEach((st) => { wins[dir(st[1], st[2], st[3])]++; });
  const bar = ([l, x, y, d, fmt]) => {
    if (x == null || y == null) return `<div class="cmpr"><div class="cl"><span></span><b>${l}</b><span></span></div><p class="sub nodata">Not enough games yet</p></div>`;
    const top = Math.max(x, y) || 1, w = dir(x, y, d), len = (v) => Math.max(3, Math.round((v / top) * 100));
    return `<div class="cmpr"><div class="cl"><span class="${w === 1 ? 'w a' : ''}">${fmt(x)}</span><b>${l}</b><span class="${w === 2 ? 'w b' : ''}">${fmt(y)}</span></div>
      <div class="cb"><div class="ta"><i class="${w === 1 ? 'w' : ''}" data-w="${len(x)}"></i></div><div class="tb"><i class="${w === 2 ? 'w' : ''}" data-w="${len(y)}"></i></div></div></div>`;
  };
  // ---- play style radar: each axis is scaled to the better of the two players
  const rel = (x, y, d) => {
    if (x == null || y == null) return [0.5, 0.5];
    const m = d > 0 ? Math.max(x, y) : Math.min(x, y);
    if (!m) return d > 0 ? [0.5, 0.5] : [x ? 0.12 : 1, y ? 0.12 : 1];
    return [x, y].map((v) => Math.max(0.12, d > 0 ? v / m : m / (v || 1e-9)));
  };
  const axes = [['Speed', r.a.ms, r.b.ms, -1], ['Accuracy', r.a.clean, r.b.clean, 1], ['No hints', r.a.nohint, r.b.nohint, 1], ['Streak', me.bestStreak || 0, f.bestStreak || 0, 1], ['Activity', r.a.games, r.b.games, 1], ['Experience', me.totalPoints || 0, f.totalPoints || 0, 1]];
  const RC = [150, 118], RR = 76, ang = (i) => ((-90 + i * 60) * Math.PI) / 180;
  const at = (i, v) => [RC[0] + RR * v * Math.cos(ang(i)), RC[1] + RR * v * Math.sin(ang(i))].map((n) => n.toFixed(1)).join(' ');
  const poly = (k) => axes.map((ax, i) => `${i ? 'L' : 'M'}${at(i, rel(ax[1], ax[2], ax[3])[k])}`).join('') + 'Z';
  const ring = (v) => axes.map((_, i) => `${i ? 'L' : 'M'}${at(i, v)}`).join('') + 'Z';
  const radar = `<svg viewBox="0 0 300 236" class="radar" role="img" aria-label="Play style compared on speed, accuracy, hints, streak, activity and experience">
    ${[1 / 3, 2 / 3, 1].map((v) => `<path class="rg" d="${ring(v)}"/>`).join('')}
    ${axes.map((_, i) => `<path class="rg" d="M${RC.join(' ')}L${at(i, 1)}"/>`).join('')}
    <g class="rpoly"><path class="rf a" d="${poly(0)}"/><path class="rf b" d="${poly(1)}" style="animation-delay:.15s"/></g>
    ${axes.map((ax, i) => { const c = Math.cos(ang(i)), [x, y] = [RC[0] + (RR + 14) * c, RC[1] + (RR + 14) * Math.sin(ang(i)) + 4]; return `<text class="rl" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end'}">${ax[0]}</text>`; }).join('')}</svg>`;
  // ---- points per day
  const all = [...r.a.ys, ...r.b.ys], max = Math.max(1, ...all), lo = Math.min(...all) * 0.8, X = (i) => 6 + (i * 308) / 13, Y = (v) => 108 - ((v - lo) / (max - lo || 1)) * 92; // the scale starts a little under the lowest day so differences show
  const line = (ys) => ys.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const dot = (side, k) => { const i = side.ys.indexOf(side.best); return side.best ? `<circle class="bd ${k}" cx="${X(i).toFixed(1)}" cy="${Y(side.best).toFixed(1)}" r="4.5"/>` : ''; };
  const dShort = (k) => fmtDate(k, { weekday: 'short', day: 'numeric', month: 'short' });
  const chart = `<svg viewBox="0 0 320 120" class="achart" role="img" aria-label="Points per day for you and @${N}, last 14 days">
    <path class="base" d="M0 108H320"/>
    <path class="ar a" d="${line(r.a.ys)}L${X(13)} 108L${X(0)} 108Z"/><path class="ar b" d="${line(r.b.ys)}L${X(13)} 108L${X(0)} 108Z"/>
    <path class="ln a" pathLength="1" d="${line(r.a.ys)}"/><path class="ln b" pathLength="1" d="${line(r.b.ys)}" style="animation-delay:.2s"/>
    ${dot(r.a, 'a')}${dot(r.b, 'b')}<line id="gl" x1="0" x2="0" y1="6" y2="108"/></svg>`;
  // ---- header
  const lead = r.you - r.them, tot = r.n || 1;
  const verdict = !r.n ? ['even', 'No shared boards yet. Play the same puzzles to start a rivalry.']
    : lead > 0 ? ['a', `You lead by ${lead}`] : lead < 0 ? [`b`, `@${N} leads by ${-lead}`] : ['even', 'All square'];
  const runTxt = r.run.len >= 2 ? `${r.run.who === 1 ? 'You have' : '@' + N + ' has'} won the last ${r.run.len} boards in a row.` : '';
  const last = r.rounds.slice(-12);
  const form = last.length ? `<div class="form" role="img" aria-label="Last ${last.length} shared boards, oldest first">${last.map((x, i) => `<i class="fc ${x.r === 1 ? 'a' : x.r === -1 ? 'b' : 't'}" style="--i:${i}" title="${dShort(x.date)}, ${GAMES.find((g) => g[0] === x.game)[1]}: ${x.r === 1 ? 'you won' : x.r === -1 ? '@' + f.username + ' won' : 'level'}"></i>`).join('')}</div>
    <div class="legend"><span><em style="background:var(--accent)"></em>You won</span><span><em style="background:var(--sage)"></em>@${N} won</span><span><em class="lv"></em>Level</span></div>${runTxt ? `<p class="sub run">${runTxt}</p>` : ''}` : '<p class="sub nodata">No shared boards in the last 30 days.</p>';
  const byGame = r.byGame.map((g) => `<div class="gt ${g.you > g.them ? 'la' : g.you < g.them ? 'lb' : ''}"><small>${g.l}</small><b><span class="a">${g.you}</span><i>:</i><span class="b">${g.them}</span></b></div>`).join('');
  const bestLine = (s2, who) => (s2.best ? `<span>${who} best day <b>${s2.best.toLocaleString()}</b> on ${dShort(s2.bestAt)}</span>` : '');
  box.innerHTML = `<div class="vsh">
      <div class="who a"><span class="pf">${pet(me.avatar || 0)}</span><b>You</b><em class="lvc">Lv ${levelOf(me.totalPoints)}</em></div>
      <div class="score"><span class="vsb">VS</span><div class="big"><b class="a" id="ty">0</b><i>:</i><b class="b" id="tf">0</b></div><small>boards won</small></div>
      <div class="who b"><span class="pf">${pet(f.avatar || 0)}</span><b>@${N}</b><em class="lvc">Lv ${levelOf(f.totalPoints)}</em></div>
    </div>
    <div class="tug" role="img" aria-label="${r.you} wins for you, ${r.tie} level, ${r.them} wins for @${N}">${r.n ? `<i class="a" data-w="${(r.you / tot) * 100}"></i><i class="t" data-w="${(r.tie / tot) * 100}"></i><i class="b" data-w="${(r.them / tot) * 100}"></i>` : '<i class="t" data-w="100"></i>'}</div>
    <p class="verdict ${verdict[0]}"><span>${verdict[1]}</span></p>
    <h3 class="ch">Recent form</h3>${form}
    <h3 class="ch">By game</h3><div class="games">${byGame}</div>
    <h3 class="ch">Play style</h3>${radar}
    <div class="legend c"><span><em style="background:var(--accent)"></em>You</span><span><em style="background:var(--sage)"></em>@${N}</span></div>
    <h3 class="ch">Scoreboard <span class="cw"><b class="a">${wins[1]}</b> : <b class="b">${wins[2]}</b></span></h3>
    <div class="cmp">${stats.map(bar).join('')}</div>
    <h3 class="ch">Points per day</h3>${chart}
    <p class="readout" id="ro">Touch the chart to compare a day.</p>
    <div class="best">${bestLine(r.a, 'Your')}${bestLine(r.b, '@' + N + '\'s')}</div>
    <p class="sub note">Last ${H2H_DAYS} days, ranked games only. Solve time compares boards you both played.</p>
    <button class="link" data-rm>Remove friend</button>`;
  // ---- motion: bars and the tug of war grow in, the score counts up
  const grow = () => $$('[data-w]', box).forEach((i) => { i.style[i.parentElement.classList.contains('tug') ? 'flexGrow' : 'width'] = i.parentElement.classList.contains('tug') ? i.dataset.w : i.dataset.w + '%'; });
  if (calm) grow(); else requestAnimationFrame(() => requestAnimationFrame(grow));
  const count = (id, to) => {
    const e = $(id, box), step = Math.ceil(to / 18);
    let k = 0;
    if (calm || !to) { e.textContent = to; return; }
    const t = setInterval(() => { k = Math.min(to, k + step); e.textContent = k; if (k >= to) clearInterval(t); }, 55);
  };
  count('#ty', r.you); count('#tf', r.them);
  const svg = $('.achart', box), gl = $('#gl', box), ro = $('#ro', box);
  const probe = (e) => {
    const bb = svg.getBoundingClientRect(), i = Math.max(0, Math.min(13, Math.round((((e.clientX - bb.left) / bb.width) * 320 - 6) / (308 / 13))));
    gl.setAttribute('x1', X(i)); gl.setAttribute('x2', X(i)); gl.style.opacity = 1;
    ro.innerHTML = `${dShort(r.days[i])}: <b class="a">You ${r.a.ys[i].toLocaleString()}</b> <b class="b">@${N} ${r.b.ys[i].toLocaleString()}</b>`;
  };
  svg.addEventListener('pointermove', probe); svg.addEventListener('pointerdown', probe);
  $('[data-rm]', box).addEventListener('click', async () => {
    if (!confirm(`Remove @${f.username} from your friends?`)) return;
    try { await S.be.removeFriend(f.uid); s.remove(); changed?.(); } catch { toast('Could not remove. Try again.'); }
  });
}

// ---------------- profile ----------------
// Ranked results kept on this device (restored from the leaderboard after a Google sign-in), grouped by game.
function myGames() {
  const by = { easy: [], moderate: [], hard: [], time: [] };
  for (const [date, day] of Object.entries(hist())) for (const [k, r] of Object.entries(day)) {
    if (!r || r.practice) continue;
    by[k === 'time' ? 'time' : k === 'level' ? r.diff || legacyDiff(date) : k.slice(6)]?.push(r);
  }
  return by;
}
// Levels run on total points: level L starts at 400 x (L-1)^2 points.
const levelOf = (xp) => Math.floor(Math.sqrt((xp || 0) / 400)) + 1;
const RANKS = ['Pet Pal', 'Sniffer', 'Tracker', 'Puzzler', 'Whisker Pro', 'Pawster', 'Brain Cat', 'Grand Pet', 'Legend', 'Pet Master'];
function badgeList(u, by, H) {
  const all = Object.values(by).flat(), perfect = all.filter((r) => !r.mistakes && !r.hints).length;
  const stars = all.reduce((t, r) => t + (r.stars || 0), 0), solved = u.solved || 0, best = u.bestStreak || 0, xp = u.totalPoints || 0;
  const fullDay = Math.max(0, ...Object.values(H).map((d) => Object.values(d).filter((r) => r && !r.practice).length));
  const hardClean = by.hard.filter((r) => !r.mistakes && !r.hints).length;
  return [ // emoji, name, how to earn, progress, goal
    ['🐾', 'First paw', 'Solve your first puzzle', solved, 1],
    ['🏆', 'Regular', 'Solve 25 puzzles', solved, 25],
    ['👑', 'Veteran', 'Solve 100 puzzles', solved, 100],
    ['🏛️', 'Legend', 'Solve 365 puzzles', solved, 365],
    ['📅', 'Week warrior', 'Reach a 7-day streak', best, 7],
    ['🌙', 'Fortnight', 'Reach a 14-day streak', best, 14],
    ['🗓️', 'Monthly', 'Reach a 30-day streak', best, 30],
    ['🧱', 'Unbreakable', 'Reach a 100-day streak', best, 100],
    ['💎', 'Flawless five', 'Five spotless solves (no wrong pets, no hints)', perfect, 5],
    ['🧠', 'Mastermind', '25 spotless solves', perfect, 25],
    ['🦾', 'Untouchable', '100 spotless solves', perfect, 100],
    ['⚡', 'Lightning', 'Solve any board in under 45 seconds', all.some((r) => r.ms < 45000) ? 1 : 0, 1],
    ['🐆', 'Cheetah', 'Solve a Hard board in under 5 minutes', by.hard.some((r) => r.ms < 300000) ? 1 : 0, 1],
    ['🔩', 'Hard as nails', '10 spotless Hard solves', hardClean, 10],
    ['🏔️', 'Hard core', 'Solve 25 Hard boards', by.hard.length, 25],
    ['⏱️', 'Time lord', 'Solve 25 Time Attack boards', by.time.length, 25],
    ['🎪', 'Full house', 'Play all four games in one day', fullDay, 4],
    ['🌠', 'Constellation', 'Earn 300 stars', stars, 300],
    ['💰', 'Point hoarder', 'Reach 25,000 points', xp, 25000],
    ['🚀', 'Pet master', 'Reach level 10', levelOf(xp), 10],
  ];
}
// Badges earned right now, as [emoji, name, rule, progress, goal] rows (checkWin compares before and after a solve).
const earnedBadges = () => badgeList(S.me, myGames(), hist()).filter((b) => b[3] >= b[4]);
function me() {
  const u = S.me, by = myGames(), all = Object.values(by).flat();
  const perfect = all.filter((r) => !r.mistakes && !r.hints).length;
  const avg = all.length ? fmtTime(all.reduce((t, r) => t + r.ms, 0) / all.length) : '–';
  const since = u.createdAt ? `Playing since ${fmtDate(dateKey(new Date(u.createdAt)), { day: 'numeric', month: 'long', year: 'numeric' })}` : '';
  const H = hist(), xp = u.totalPoints || 0, lv = levelOf(xp), from = 400 * (lv - 1) ** 2, span = 400 * (2 * lv - 1);
  const pct = Math.round(((xp - from) / span) * 100);
  const week = [...Array(7)].map((_, i) => addDays(S.today, i - 6));
  const badges = badgeList(u, by, H), seenKey = 'purr:badges:' + u.uid, seen = ls.get(seenKey, []);
  const got = badges.filter((b) => b[3] >= b[4]);
  ls.set(seenKey, got.map((b) => b[1]));
  return {
    html: `<div class="hero"><div class="ring" style="--p:${pct}"><div class="in">${pet(u.avatar || 0)}</div><em>Lv ${lv}</em></div>
        <div><h1>@${esc(u.username)}</h1><p class="rank">Level ${lv} · ${RANKS[Math.min(lv - 1, RANKS.length - 1)]}</p><p class="sub">${xp.toLocaleString()} / ${(400 * lv * lv).toLocaleString()} points to level ${lv + 1}</p></div></div>
      <div class="flame"><div class="fl"><i>🔥</i><div><b>${u.streak || 0}</b><span>day streak</span></div><div class="bs"><b>${u.bestStreak || 0}</b><span>best</span></div></div>
        <div class="wk">${week.map((k) => { const n = Object.values(H[k] || {}).filter(Boolean).length; return `<div class="${n ? 'on' : ''} ${k === S.today ? 'td' : ''}"><i>${n ? '🐾' : ''}</i><span>${parseKey(k).toLocaleDateString(undefined, { weekday: 'narrow' })}</span></div>`; }).join('')}</div></div>
      <div class="opt"><b>Badges · ${got.length} of ${badges.length}</b>
        <div class="bdgs">${badges.map(([e, n, d, p, g]) => `<button class="bdg ${p >= g ? 'on' + (seen.includes(n) ? '' : ' new') : ''}" data-bdg="${esc(n + ': ' + (p >= g ? d + ' (earned)' : d + ' · ' + Math.min(p, g) + ' of ' + g))}"><i>${e}</i><span>${n}</span></button>`).join('')}</div></div>
      <div class="opt statsec"><b>Your stats</b><div class="stats">
        <div class="stat"><b>${u.solved || 0}</b><span>Puzzles solved</span></div><div class="stat"><b>${xp.toLocaleString()}</b><span>Total points</span></div>
        <div class="stat"><b>${perfect}</b><span>Spotless solves</span></div><div class="stat"><b>${avg}</b><span>Average solve time</span></div>
      </div></div>
      <p class="sub note">${since ? since + '. ' : ''}Spotless means no wrong pets and no hints. Badges use ranked games saved on this device. Tap a badge for details.</p>
      <div class="set">
        <div class="opt"><b>Your pet</b><div class="avatars" id="av">${ANIMALS.map((c, i) => `<button class="avatar" aria-label="${c.n}" aria-pressed="${i === (u.avatar || 0)}" data-i="${i}">${pet(i)}</button>`).join('')}</div></div>
        ${S.be.link ? (S.be.linked() ? `<div class="opt"><b>Progress saved</b><p class="sub">Linked to ${esc(S.be.linked())}. Sign in with it to get your results back on any device.</p></div>`
          : '<div class="opt"><b>Keep your progress</b><p class="sub">Right now it lives in this browser and is lost if site data is cleared. Sign in with Google to keep it.</p><button class="btn" data-link>Sign in with Google</button></div>') : ''}
        <button class="link" data-how>How to play</button>
        ${S.be.mode === 'local' ? '<button class="link" data-reset>Reset demo data</button>' : ''}
      </div>`,
    bind(el) {
      el.addEventListener('click', async (e) => {
        const a = e.target.closest("[data-i]");
        const bd = e.target.closest('[data-bdg]'); if (bd) return toast(bd.dataset.bdg, 3500);
        if (e.target.closest('[data-how]')) return howTo();
        if (e.target.closest('[data-link]')) return linkGoogle(() => go('me'));
        if (a) { try { S.me = await S.be.setAvatar(+a.dataset.i); go('me'); } catch { toast('Could not save'); } }
        if (e.target.closest('[data-reset]') && confirm('Erase all demo data on this device?')) { localStorage.clear(); location.reload(); }
      });
    },
  };
}

// ---------------- game ----------------
const X_SVG = '<svg class="x" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="#fff" stroke-width="3.6" stroke-linecap="round" fill="none"/></svg>';
const RED_X = '<svg class="x bad-x" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="#fff" stroke-width="6.4" stroke-linecap="round" fill="none"/><path d="M5 5l14 14M19 5L5 19" stroke="#D32F45" stroke-width="3.6" stroke-linecap="round" fill="none"/></svg>';
const RULED_X = '<svg class="x ruled" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="4" fill="#4CAF50" stroke="#fff" stroke-width="1.6"/><path d="M7 7l10 10M17 7L7 17" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>';
const NAMES = ['yellow', 'light pink', 'magenta', 'purple', 'teal', 'blue', 'green', 'orange', 'coral', 'taupe'];
const PRAISE = ['Well done!', 'Well spotted!', 'Nice one!', 'Great find!', 'Purr-fect!', 'Spot on!', 'Clever!', 'Pawsome!'];
let lastPraise = -1;
function praise(i) {
  const wrap = $('.board-wrap'), cell = $('.cell[data-i="' + i + '"]'); if (!wrap || !cell) return;
  let k; do { k = Math.floor(Math.random() * PRAISE.length); } while (k === lastPraise); lastPraise = k;
  const w = wrap.getBoundingClientRect(), c = cell.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'praise'; el.setAttribute('aria-hidden', 'true'); el.textContent = PRAISE[k];
  wrap.append(el);
  const half = el.offsetWidth / 2 + 6;
  el.style.left = Math.min(Math.max(c.left - w.left + c.width / 2, half), w.width - half) + 'px';
  const y = c.top - w.top + c.height / 2;
  el.style.top = y + 'px';
  el.classList.toggle('below', y < 50); // top row: show it under the tile, clear of the counters above
  setTimeout(() => el.remove(), 1100);
}
// A correct find: the tile flashes, a ring spreads and sparks fly out. It is drawn over the board, not in
// the cell, because the next tap redraws every cell. Under 0.7 s, never takes taps; seasons change the sparks.
const SPARK = {
  star: '<path d="M10 1l2.65 5.9 6.45.7-4.8 4.35 1.3 6.35L10 15.1l-5.6 3.2 1.3-6.35-4.8-4.35 6.45-.7Z"/>',
  christmas: '<path class="ink" d="M10 1v18M2.2 5.5l15.6 9M2.2 14.5l15.6-9"/><path d="M10 1v18M2.2 5.5l15.6 9M2.2 14.5l15.6-9"/>', // snowflake, dark edge under it
  newyear: '<rect x="6" y="2" width="8" height="16" rx="2"/>',       // confetti
};
function sparkle(i) {
  const wrap = $('.board-wrap'), cell = $('.cell[data-i="' + i + '"]'); if (!wrap || !cell) return;
  const el = document.createElement('div'), shape = activeSeason() || 'star';
  el.className = 'found ' + shape; el.setAttribute('aria-hidden', 'true');
  wrap.append(el);
  const o = el.getBoundingClientRect(), c = cell.getBoundingClientRect(), size = c.width, reach = Math.max(size, 44); // small tiles still get a visible burst
  const sparks = Array.from({ length: 8 }, (_, k) => { const a = (k + .5) * Math.PI / 4, d = reach * (k % 2 ? 1.4 : 1.05); return `<svg class="spark" viewBox="0 0 20 20" style="--dx:${Math.round(Math.cos(a) * d)}px;--dy:${Math.round(Math.sin(a) * d)}px">${SPARK[shape]}</svg>`; }).join('');
  el.innerHTML = `<div class="spot" style="left:${c.left - o.left + size / 2}px;top:${c.top - o.top + c.height / 2}px;--size:${size}px;--spark:${Math.round(reach * .45)}px"><i class="flash"></i><i class="ring"></i>${sparks}</div>`;
  setTimeout(() => el.remove(), 700);
}
const COLORS = ['#E3B93F', '#E6A8C7', '#C45C8E', '#8E7BD0', '#4FB3A6', '#5B9BE0', '#7DBE5A', '#EE8A4C', '#E0645C', '#A79384'];
function stopTimer() { clearInterval(timer); timer = null; }
// ---- game clock ----
// Only the player stops it: the Pause button, Rules, or Back. It counts wall-clock time, so time spent
// outside the app still counts, even if the phone froze or closed the page: the save records when it was
// made and whether the clock was stopped. Capped at the most a result may report (firestore.rules).
const MAX_MS = 86400000;
function tick() {
  if (!G || G.done) return;
  const now = Date.now();
  if (!G.paused) G.ms = Math.min(MAX_MS, G.ms + Math.max(0, now - G.last));
  G.last = now;
  const t = $('#tm'); if (t) t.textContent = fmtTime(G.ms);
}
function startGame(mode, date, diff) {
  dropKind('game'); addLayer(quitGame, 'game');
  document.body.classList.add('playing'); // hides the seasonal decoration while a board is open
  app.innerHTML = `<div class="loader">${pet(S.me.avatar || 0)}</div>`;
  setTimeout(async () => {
    const level = levelFor(date), cfg = configFor(mode, level, diff, date), p = await getPuzzle(mode, level, cfg), n = p.size;
    const sv = ls.get(gKey(mode, date, diff));
    const ok = sv && sv.cells?.length === n * n, now = Date.now();
    const away = ok && sv.paused === false && sv.at ? Math.max(0, now - sv.at) : 0; // older saves have no `at`
    G = {
      mode, date, level, diff, cfg, n, regions: p.regions, solution: p.solution,
      cells: ok ? sv.cells.map((v, i) => (v === 2 && p.solution[(i / n) | 0] !== i % n ? 3 : v)) : new Array(n * n).fill(0), ms: ok ? Math.min(MAX_MS, sv.ms + away) : 0, mistakes: ok ? sv.mistakes : 0, hints: ok ? sv.hints : 0, hintPaid: ok ? sv.hintPaid ?? -1 : -1,
      undo: [], paused: !!(ok && sv.paused), done: false, practice: date !== S.today, last: now, pop: -1,
    };
    renderGame();
    drawPause();
    persist();
    timer = setInterval(() => {
      tick();
      const slot3 = Math.floor(Date.now() / 3000); if (G && !G.done && slot3 !== G._sv) { G._sv = slot3; persist(); }
    }, 250);
  }, 40);
}
function persist() {
  if (!G || G.done) return;
  tick();
  ls.set(gKey(G.mode, G.date, G.diff), { cells: G.cells, ms: G.ms, at: G.last, paused: G.paused, mistakes: G.mistakes, hints: G.hints, hintPaid: G.hintPaid, diff: G.diff });
}

// Cell values: 0 empty, 1 white ✕ note, 2 correct pet (locked), 3 wrong pet = red ✕ (locked, cost a life).
// Every pet is judged against the unique solution, so a correct pet can never be blamed for a wrong one.
function renderGame() {
  const { cfg, mode, n } = G;
  app.innerHTML = `<main class="play">
    <div class="bar"><button class="iconbtn" data-act="back" aria-label="Back">${ico(I.back)}</button>
      <h2>${mode === 'level' ? 'Score Attack' : 'Time Attack'}<small>Puzzle ${G.level} · ${mode === 'level' ? cfg.name + ' · ' : ''}${n}×${n}${G.practice ? ' · practice' : ''}</small></h2>
      <button class="pausebtn" data-act="pause" id="pb"><i id="pi"></i><span><b id="tm">${fmtTime(G.ms)}</b><small id="pl"></small></span></button></div>
    <div class="stat-row" id="st"></div>
    <div class="hintmsg" id="hm" hidden></div>
    <div class="board-wrap" style="position:relative"><div class="board" id="bd" style="--n:${n}"></div></div>
    <div class="hintbar" id="hb" hidden></div>
    <div class="tools">
      <button class="tool" data-act="undo">${ico(I.undo)}Undo</button>
      <button class="tool" data-act="hint">${ico(I.bulb)}Hint<b id="hc" hidden></b></button>
      <button class="tool" data-act="clear">${ico(I.eraser)}Clear</button>
      <button class="tool" data-act="help"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17.5v.1"/></svg>Rules</button></div>
  </main>`;
  paint();
  $('.play').addEventListener('click', (e) => {
    const c = e.target.closest('[data-i]'), a = e.target.closest('[data-act]');
    if (c) tap(+c.dataset.i);
    if (a) act(a.dataset.act);
  });
}
function paint() {
  if (!G) return;
  const { n, cells, regions } = G, icon = S.me.avatar || 0; // the pet you picked is the pet you place
  const hv = G.hv, st = hv && hv.steps[hv.k], ghost = new Set(st?.ghost || []), ruled = new Set(st?.ruled || []), out = new Set(st?.outline || []), tgt = st ? st.target : -1;
  let b = '';
  for (let i = 0; i < n * n; i++) {
    const r = (i / n) | 0, c = i % n, v = cells[i];
    const cls = ['cell', c < n - 1 && regions[i] !== regions[i + 1] && 'rB', r < n - 1 && regions[i] !== regions[i + n] && 'bB', c === n - 1 && 'eR', r === n - 1 && 'eB',
      v === 3 && i === G.pop && 'bad', i === G.pop && 'pop', v === 1 && 'marked',
      hv && !(ghost.has(i) || ruled.has(i) || out.has(i) || i === tgt || v >= 2) && 'hv-dim', hv && out.has(i) && 'hv-out',
      hv && st.src.includes(i) && 'hv-src', i === tgt && 'hv-target'].filter(Boolean).join(' ');
    const inner = hv && (ghost.has(i) || i === tgt) ? pet(icon) : hv && ruled.has(i) ? RULED_X : v === 3 ? RED_X : v === 2 ? pet(icon) : v === 1 ? X_SVG : '';
    b += `<button class="${cls}" data-i="${i}" style="background:${COLORS[regions[i]]};--i:${i}" aria-label="Row ${r + 1} column ${c + 1}, region ${regions[i] + 1}, ${v === 3 ? 'wrong pet, locked' : v === 2 ? 'pet, locked' : v === 1 ? 'marked' : 'empty'}">${inner}</button>`;
  }
  $('#bd').innerHTML = b; G.pop = -1;
  const placed = cells.filter((v) => v === 2).length, pen = G.mode === 'level' ? '−50 pts each' : '+15 s each';
  $('#st').innerHTML = `<span>Pets <b>${placed}/${n}</b></span><span class="lives" aria-label="${LIVES - G.mistakes} of ${LIVES} lives left">${[0, 1, 2].map((k) => `<i class="${k < LIVES - G.mistakes ? 'on' : ''}">♥</i>`).join('')} <small style="font-weight:500">${pen}</small></span><span>Hints <b>${G.hints}</b></span>`;
  const hc = $('#hc'); hc.hidden = !G.hints; hc.textContent = G.hints;
}
function setPaused(p) {
  if (!G || G.done || G.hv) return;
  tick(); G.paused = p; // count the time up to this moment before changing state
  drawPause(); persist();
}
// Board cover and button label for the current pause state.
function drawPause() {
  const wrap = $('.board-wrap'); if (!wrap) return;
  const p = G.paused;
  $('#bd').classList.toggle('paused', p); $('.pause')?.remove();
  if (p) $$('.found, .praise').forEach((e) => e.remove()); // they would point at the hidden pet
  if (p) wrap.insertAdjacentHTML('beforeend', `<div class="pause"><button class="btn" data-act="resume">${ico(I.play, 'width="18" height="18" fill="currentColor"')}Resume</button></div>`);
  $('#pi').innerHTML = ico(p ? I.play : I.pause); $('#pl').textContent = p ? 'Resume' : 'Pause';
  $('#pb').setAttribute('aria-label', p ? 'Resume the game' : 'Pause the game');
}
// Leaving by Back is a deliberate stop: the board is no longer on screen, so the game is saved paused.
function quitGame() {
  if (G && !G.done) { tick(); G.paused = true; persist(); }
  go(S.tab);
}
function act(a) {
  if (!G) return;
  if (G.hv && a !== 'back') { if (a === 'hv-apply') endHint(true); else if (a === 'hv-close') endHint(false); else if (a === 'pause') { endHint(false); setPaused(true); } return; }
  if (a === 'back') quitGame();
  else if (a === 'pause') setPaused(!G.paused);
  else if (a === 'resume') setPaused(false);
  else if (a === 'help') { setPaused(true); howTo(); }
  else if (G.paused || G.done) return;
  else if (a === 'undo') undo();
  else if (a === 'hint') hint();
  else if (a === 'clear') { if (G.cells.includes(1) && confirm('Remove all your white ✕ notes? Pets and red ✕ stay.')) { G.cells = G.cells.map((v) => (v === 1 ? 0 : v)); G.undo = []; paint(); persist(); } else if (!G.cells.includes(1)) toast('No white ✕ notes to clear'); }
}
// Undo only reverts white ✕ notes (adding or removing one); pets and red ✕ are never touched.
function undo() {
  for (let k = G.undo.length - 1; k >= 0; k--) {
    const u = G.undo[k];
    if (G.cells[u.i] !== u.nv) continue;
    const step = u.g ? G.undo.filter((x) => x.g === u.g) : [u];
    for (const x of step) if (G.cells[x.i] === x.nv) G.cells[x.i] = x.v;
    G.undo = G.undo.filter((x) => !step.includes(x)); paint(); persist(); return;
  }
  toast('Nothing to undo. Only white ✕ notes can be undone; pets and red ✕ are final.');
}
// One tap toggles a white ✕ note; a second tap on the same tile within 350 ms places a pet.
// A pet is final: correct -> pet, wrong -> red ✕ and a life lost. Neither can be tapped away.
const DOUBLE_MS = 350;
function tap(i) {
  if (!G || G.paused || G.done || G.hv) return;
  const now = performance.now(), v = G.cells[i], last = G.lt;
  if (v >= 2) return; // locked
  if (last && last.i === i && now - last.t < DOUBLE_MS) { // double tap: place a pet
    G.lt = null;
    const u = G.undo[G.undo.length - 1]; if (u && u.i === i && u.at === last.t) G.undo.pop(); // drop the first tap's note
    const right = G.solution[(i / G.n) | 0] === i % G.n;
    G.cells[i] = right ? 2 : 3; G.pop = i;
    if (right) buzz(12); else { G.mistakes++; buzz(60); }
    paint(); persist();
    if (right && G.cells.filter((v) => v === 2).length < G.n) { sparkle(i); praise(i); } // the last pet gets the win wave instead
    if (G.mistakes >= LIVES) return gameOver();
    return checkWin();
  }
  G.lt = { i, t: now };
  const nv = v === 0 ? 1 : 0; G.undo.push({ i, v, nv, at: now }); G.cells[i] = nv;
  paint(); persist();
}
// ---- hint: ONE logical step at a time, shown on the board (see hints.js). A hint either crosses squares
// out or places one pet; it never guesses and never shows a pet other than the one it places. ----
const unitLabel = (type, idx) => (type === 'region' ? '<span class="sw" style="background:' + COLORS[idx] + '"></span><b>' + NAMES[idx] + '</b> region' : type === 'row' ? '<b>row ' + (idx + 1) + '</b>' : '<b>column ' + (idx + 1) + '</b>');
const listOf = (items) => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]);
const squares = (k) => (k === 1 ? 'the highlighted square' : 'all ' + k + ' highlighted squares');

// Turns an engine step into what to draw: { outline, ruled, target, src, msg }.
function hintView(h) {
  const { n, regions } = G, k = h.todo.length;
  if (h.kind === 'cross') {
    return { outline: h.todo, ruled: h.todo, target: -1, src: h.pets,
      msg: (h.pets.length === 1 ? 'A pet rules' : 'Each pet rules') + ' out every other square in its row, column and colour, plus every touching square. Cross out ' + squares(k) + '.' };
  }
  if (h.kind === 'single') {
    const tiles = unitCells(n, regions, h.type, h.idx);
    return { outline: tiles, ruled: [], target: h.i, src: [],
      msg: tiles.length === 1 ? 'The ' + unitLabel(h.type, h.idx) + ' is a single square, so its pet goes here.'
        : 'Only one square is left in the ' + unitLabel(h.type, h.idx) + ', so its pet goes here.' };
  }
  if (h.kind === 'confine') {
    const lt = h.lineType, lines = listOf(h.lines.map((x) => unitLabel(lt, x))), regs = listOf(h.regions.map((x) => unitLabel('region', x))), one = h.lines.length === 1;
    const msg = h.dir === 'regions'
      ? (one ? 'Every open square of the ' + regs + ' is in ' + lines + ', so the pet of ' + lines + ' must come from this region. Cross out ' + squares(k) + ' in the rest of ' + lines + '.'
             : 'The ' + regs + ' only have open squares in ' + lines + ', so the pets of those lines must come from these regions. Cross out ' + squares(k) + ' in the rest of those lines.')
      : (one ? 'Every open square in ' + lines + ' belongs to the ' + regs + ', so that region’s pet must be in ' + lines + '. Cross out ' + squares(k) + ' in the rest of that region.'
             : 'The open squares in ' + lines + ' all belong to the ' + regs + ', so those regions’ pets must be in these lines. Cross out ' + squares(k) + ' in the rest of those regions.');
    return { outline: h.keep, ruled: h.todo, target: -1, src: [], msg };
  }
  if (h.kind === 'block') {
    return { outline: h.keep, ruled: h.todo, target: -1, src: [],
      msg: (k === 1 ? 'A pet on the highlighted square' : 'A pet on any highlighted square') + ' would rule out every open square of the ' + unitLabel(h.victim.type, h.victim.idx) + ' (dashed). So no pet can go there: cross out ' + squares(k) + '.' };
  }
  return { outline: unitCells(n, regions, h.type, h.idx), ruled: [], target: h.i, src: [],
    msg: 'No simple rule gives the next step here. Looking a few moves ahead, the pet of the ' + unitLabel(h.type, h.idx) + ' can only go here.' };
}
function hint() {
  const h = nextHint({ n: G.n, regions: G.regions, solution: G.solution, cells: G.cells, eye: G.n <= 8 }); if (!h) return; // boards up to 8×8 are the by-eye levels
  // Crossing out around pets you already placed is free. Any other hint is charged when it is shown (it
  // reveals the step), but at most once per pet: every further hint until the next pet is placed is covered.
  const placed = G.cells.filter((v) => v === 2).length, charged = !h.free && G.hintPaid !== placed;
  if (charged) { G.hints++; G.hintPaid = placed; persist(); }
  G.hv = { h, steps: [hintView(h)], k: 0 };
  G.hv.layer = addLayer(() => endHint(false), 'hint');
  const hm = $('#hm'), hb = $('#hb'), cost = h.free ? 'Free hint' : charged ? 'Hint used · ' + (G.mode === 'level' ? '−75 pts' : '+30 s') : 'Hint · already counted for this pet';
  hm.innerHTML = '<button class="hclose" data-act="hv-close" aria-label="Close hint">✕</button><small>' + cost + '</small><p>' + G.hv.steps[0].msg + '</p>';
  hb.innerHTML = '<button class="btn" data-act="hv-apply">Apply</button>';
  hb.classList.remove('two');
  $('#st').hidden = true; $('.tools').hidden = true; hm.hidden = false; hb.hidden = false;
  paint();
}
function endHint(apply) {
  const hv = G?.hv; if (!hv) return;
  G.hv = null; removeLayer(hv.layer);
  $('#hm').hidden = true; $('#hb').hidden = true; $('#st').hidden = false; $('.tools').hidden = false;
  if (apply) {
    applyHint(G.cells, hv.h);
    for (const i of hv.h.todo) G.undo.push({ i, v: 0, nv: 1, g: hv.h }); // one Undo takes back all of a hint's ✕ (todo is empty for a pet)
    if (hv.h.kind === 'single' || hv.h.kind === 'reveal') G.pop = hv.h.i;
    paint(); persist(); checkWin();
  } else paint();
}

function gameOver() {
  tick(); G.done = true; stopTimer(); // tap() has just drawn the board, with the last red ✕ shaking
  const { mode, date, practice, diff } = G;
  localStorage.removeItem(gKey(mode, date, diff));
  if (!practice) ls.set(lostKey(mode, date, diff), { ms: Math.round(G.ms), level: G.level, diff });
  buzz([80, 40, 80]);
  setTimeout(() => gameOverSheet(mode, date, false, practice, diff), 700);
}
function gameOverSheet(mode, date, fromHome, practice, diff) {
  const s = sheet(`<div class="win">
      ${pet(S.me.avatar || 0, 'win-cat')}<h2>Out of lives</h2>
      ${hearts(0)}
      <p class="sub">${mode === 'level' ? 'Score Attack · ' + lvlName(lvlCfg(date, diff, practice ? null : lostOf(mode, date, diff))) : 'Time Attack'} · Puzzle ${levelFor(date)} · ${fmtDate(date)}</p>
      <p class="sub">${practice ? 'That was a practice run, so you can try again.' : 'You used all 3 lives, so today’s ' + (mode === 'level' ? DIFFS[diff].name + ' level' : 'Time Attack') + ' is over for you. A new puzzle arrives at midnight.'}</p>
      <div class="acts">${practice ? '<button class="btn" data-retry>Try again</button>' : `<button class="btn" data-share>${ico(I.share, 'width="20" height="20" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"')}Share result</button>`}<button class="btn ghost" data-close data-home>Done</button></div></div>`);
  s.addEventListener('click', (e) => {
    if (e.target.closest('[data-share]')) share(date, mode, diff);
    if (e.target.closest('[data-retry]')) { s.remove(); open(mode, date, diff); }
    if (e.target.closest('[data-home]')) go('home');
  });
}

// A solved board: it ripples from corner to corner, the pets hop one row after another, a badge drops in
// and a shower bursts. Delays are scaled to the board size, so every board finishes before the result
// sheet opens FINALE_MS after the last pet.
const FINALE_MS = 1600;
function finale() {
  const n = G.n;
  $$('.found, .praise').forEach((e) => e.remove()); // the last find may still be celebrating
  $('#bd').classList.add('solved');
  $$('#bd .cell').forEach((c, i) => {
    const r = (i / n) | 0;
    c.classList.add('win'); c.style.setProperty('--d', ((r + (i % n)) / (2 * n - 2) * .45).toFixed(3) + 's');
    if (G.cells[i] === 2) { c.classList.add('hero'); c.style.setProperty('--h', (.35 + r / (n - 1) * .6).toFixed(3) + 's'); }
  });
  $('.board-wrap').insertAdjacentHTML('beforeend', '<div class="solved-tag" role="status">Puzzle solved!</div>');
  celebrate();
}

async function checkWin() {
  const placed = G.cells.filter((v) => v === 2).length;
  if (placed !== G.n) return;
  tick(); G.done = true; stopTimer(); paint();
  finale();
  const solved = G, solvedAt = performance.now();
  localStorage.removeItem(gKey(G.mode, G.date, G.diff));
  const { mode, date, cfg, diff } = G, r = scoreFor(mode, cfg, G);
  const rec = { score: r.score, sortKey: r.sortKey, adj: r.adj, stars: r.stars, ms: Math.round(G.ms), mistakes: G.mistakes, hints: G.hints, level: G.level, practice: G.practice, ...(G.diff ? { diff: G.diff } : {}) };
  const had = new Set(earnedBadges().map((b) => b[1]));
  const h = hist(); (h[date] ||= {})[slot(mode, diff)] = rec; saveHist(h);
  buzz([20, 40, 20]);
  if (!G.practice) {
    const sending = send(date, slot(mode, diff), rec)
      .catch((e) => toast(e.message === 'already' ? 'Already ranked for this puzzle' : 'Not sent yet. Open the app online today to rank it.', 5000));
    await Promise.race([sending, new Promise((done) => setTimeout(done, 5000))]); // a slow network must not hold back the result sheet
  }
  const fresh = earnedBadges().filter((b) => !had.has(b[1]));
  // not over another board, if the player has already left and opened one
  setTimeout(() => {
    if (G !== solved && inGame()) return;
    $('.solved-tag')?.remove(); // closing the sheet shows the board again, with its counters
    resultSheet(mode, date, rec, false, diff, fresh);
  }, Math.max(0, FINALE_MS - (performance.now() - solvedAt)));
}

// ---------------- result + share ----------------
// "How this result was built" block (result sheet and leaderboard rows). `r` comes from our history or from cleanEntry.
function calcHtml(mode, cfg, r) {
  const { lines, total } = scoreParts(mode, cfg, r), time = mode !== 'level';
  const amount = (v, i) => (time ? (i ? '+' : '') + fmtTime(v) : !i ? v : v < 0 ? '−' + -v : '+' + v);
  const line = ([label, v], i) => `<div><dt>${label}${!time && i === 1 ? ' · ' + fmtTime(r.ms) : ''}</dt><dd class="${v < 0 || (time && i) ? 'cut' : i ? 'add' : ''}">${amount(v, i)}</dd></div>`;
  return `<dl class="calc">${lines.map(line).join('')}<div class="sum"><dt>${time ? 'Final time' : 'Score'}</dt><dd>${time ? fmtTime(total) : total}</dd></div>${time ? `<div><dt>Points earned</dt><dd>+${r.score}</dd></div>` : ''}</dl>`;
}

// What the star rating means. Score Attack: clean play (wrong pets + hints). Time Attack: final time.
const starNote = (mode, n) => (mode === 'level'
  ? ['', '1 star: 3 or more wrong pets or hints', '2 stars: 1 or 2 wrong pets or hints', '3 stars: no wrong pets and no hints'][n]
  : ['', '1 star: final time of 4:00 or more', '2 stars: final time under 4:00', '3 stars: final time under 1:30'][n]) || '';
async function resultSheet(mode, date, d, fromHome, diff, fresh = []) {
  const ranked = !d.practice && date === S.today;
  const s = sheet(`<div class="win">
      ${pet(S.me.avatar || 0, 'win-cat')}<h2>${fromHome ? 'Already solved' : 'Purr-fect!'}</h2>
      <div class="stars">${[1, 2, 3].map((n) => ico(I.star, `class="${n <= d.stars ? 'on' : ''}" style="animation-delay:${n * 120}ms"`)).join('')}</div>
      <p class="starnote">${starNote(mode, d.stars)}</p>
      ${hearts(Math.max(0, LIVES - d.mistakes))}
      <p class="sub">${mode === 'level' ? 'Score Attack · ' + lvlName(lvlCfg(date, diff, d)) : 'Time Attack'} · Puzzle ${d.level} · ${fmtDate(date)}${ranked ? '' : ' · practice'}</p>
      <div class="facts"><div><b>${mode === 'level' ? d.score : fmtTime(d.adj)}</b><span>${mode === 'level' ? 'points' : 'final time'}</span></div><div><b>${fmtTime(d.ms)}</b><span>solve time</span></div><div><b>${d.hints}</b><span>${d.hints === 1 ? 'hint used' : 'hints used'}</span></div></div>
      ${calcHtml(mode, mode === 'level' ? lvlCfg(date, diff, d) : null, d)}
      <p class="sub" id="rk">${ranked ? 'Checking your rank…' : ''}</p>
      ${fresh.length ? `<div class="unlock"><b>${fresh.length === 1 ? 'New badge unlocked!' : fresh.length + ' new badges unlocked!'}</b>${fresh.map(([e, n, r], k) => `<div style="animation-delay:${k * 150}ms"><i>${e}</i><span><b>${n}</b>${r}</span></div>`).join('')}</div>` : ''}
      ${!fromHome && S.be.link && !S.be.linked() && S.today <= SAVE_PROMO_END ? '<div class="savebox"><b>Keep your progress</b><p>Your streak and results are lost if this browser clears its data. Sign in with Google to keep them.</p><button class="btn" data-save>Sign in with Google</button></div>' : ''}
      <div class="acts"><button class="btn" data-share>${ico(I.share, 'width="20" height="20" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"')}Share result</button>
        <button class="btn ghost" data-lb>See leaderboard</button>${mode === 'level' ? '<button class="btn ghost" data-more>Other levels</button>' : ''}<button class="btn ghost" data-close data-home>Done</button></div></div>`);
  s.addEventListener('click', (e) => {
    if (e.target.closest('[data-share]')) share(date, mode, diff);
    if (e.target.closest('[data-lb]')) { s.remove(); S.rank.tab = mode; S.rank.date = date; if (diff) S.rank.diff = diff; go('ranks'); }
    if (e.target.closest('[data-more]')) { s.remove(); if (inGame()) go('home'); pickLevel(date); }
    if (e.target.closest('[data-home]')) go('home');
    if (e.target.closest('[data-save]')) linkGoogle(() => $('.savebox')?.remove());
  });
  if (ranked) {
    try {
      const list = await boardFor(date, mode, diff), i = list.findIndex((u) => u.uid === S.me.uid);
      const el = $('#rk');
      if (el && i >= 0) { el.className = 'rankbox' + (i < 3 ? ' top' : ''); el.innerHTML = `<i>${['🥇', '🥈', '🥉'][i] || '🏅'}</i><span>You are <b>#${i + 1}</b> of ${list.length} today</span>`; }
      else if (el) el.textContent = 'Your result is saved.';
    } catch { /* offline */ }
  }
}
// Share text. Plain text + emoji so it reads well in any chat app. One game per message, except
// Score Attack without a level (the home card), which summarises that day's three levels.
function shareText(date, mode, diff) {
  const lv = levelFor(date), H = hist();
  const lives = (m) => '❤️'.repeat(Math.max(0, LIVES - m)) + '🤍'.repeat(Math.min(LIVES, m));
  const stars = (n) => '⭐'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
  const hints = (n) => '💡 ' + (n ? n + (n === 1 ? ' hint' : ' hints') : 'No hints');
  const l = ['🐾 Petdoku #' + lv + ' · ' + fmtDate(date)];
  if (mode === 'level' && !diff) {
    const dot = { easy: '🟢', moderate: '🟡', hard: '🔴' };
    let total = 0, solved = 0;
    l.push('🎯 Score Attack', '');
    for (const k of LEVELS) {
      const d = recOf(date, 'level', k, H), lost = !d && lostOf('level', date, k), name = dot[k] + ' ' + lvlName(lvlCfg(date, k, d || lost));
      if (d) { total += d.score; solved++; l.push(name + '  ' + stars(d.stars) + ' ' + d.score + ' pts  ' + lives(d.mistakes)); }
      else l.push(name + '  ' + (lost ? '💔 Out of lives' : '▫️ not played yet'));
    }
    if (solved > 1) l.push('', '🏆 Total ' + total + ' pts');
    l.push('', solved ? 'Can you beat my scores?' : 'Think you can do better?');
  } else {
    const d = recOf(date, mode, diff, H), lost = !d && lostOf(mode, date, diff);
    const c = mode === 'level' ? lvlCfg(date, diff, d || lost) : configFor(mode, lv, undefined, date);
    l.push((mode === 'level' ? '🎯 Score Attack · ' + lvlName(c) : '⚡ Time Attack · ' + c.size + '×' + c.size) + (d?.practice ? ' · practice' : ''), '');
    if (d) {
      const perfect = !d.mistakes && !d.hints;
      l.push(stars(d.stars) + '  ' + (mode === 'level' ? d.score + ' pts' : fmtTime(d.adj)) + (perfect ? '  ✨ Perfect run' : ''));
      if (mode === 'level') l.push('⏱️ ' + fmtTime(d.ms) + '   ' + lives(d.mistakes) + '   ' + hints(d.hints));
      else l.push(lives(d.mistakes) + '   ' + hints(d.hints) + (d.adj > d.ms ? '   ⏱️ ' + fmtTime(d.ms) + ' + ' + fmtTime(d.adj - d.ms) + ' penalty' : ''));
      l.push('', 'Can you beat ' + (mode === 'level' ? 'my score' : 'my time') + '?');
    } else if (lost) l.push('💔 Out of lives  ' + lives(LIVES), '', 'Think you can do better?');
    else l.push('Not solved yet…', '', 'Play today’s puzzle:');
  }
  l.push(location.origin + '/');
  return l.join('\n');
}
// Copies text to the clipboard. Falls back to a hidden textarea where the async clipboard API is
// missing or refused (older browsers, some in-app browsers). Returns whether it worked.
async function copyText(text) {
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
async function share(date, mode, diff) {
  const text = shareText(date, mode, diff), native = typeof navigator.share === 'function';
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

// ---------------- how to play ----------------
const DEMO = { reg: [0, 0, 1, 1, 0, 2, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3], sol: [1, 3, 0, 2] }; // 4×4 teaching board
const DEMO_PETS = DEMO.sol.map((c, r) => r * 4 + c);
function mini({ pets = [], bad = [], dim = new Set(), ruled = [], out = [], target = -1 } = {}) {
  const icon = S.me?.avatar || 0;
  const cells = DEMO.reg.map((g, i) =>
    `<div class="cell ${bad.includes(i) ? 'bad' : ''} ${dim.has(i) ? 'dim' : ''} ${out.includes(i) ? 'hv-out' : ''} ${i === target ? 'hv-target' : ''}" style="background:${COLORS[g]};--i:${i}">${bad.includes(i) ? RED_X : ruled.includes(i) ? RULED_X : pets.includes(i) || i === target ? pet(icon) : ''}</div>`).join('');
  return `<div class="board mini">${cells}</div>`;
}
const HOW = [
  { t: 'One pet in every colour', p: 'Each coloured region gets exactly one pet. Work out where each one belongs.',
    art: () => mini({ pets: DEMO_PETS }) },
  { t: 'One per row, one per column', p: 'No row or column may hold two pets. Here the highlighted row and column are already taken.',
    art: () => {
      const dim = new Set();
      for (let i = 0; i < 16; i++) if (((i / 4) | 0) !== 1 && i % 4 !== 3) dim.add(i);
      return mini({ pets: DEMO_PETS, dim });
    } },
  { t: 'No touching', p: 'Pets can’t sit next to each other, not even diagonally. A wrong pet turns into a red ✕.',
    art: () => mini({ pets: [1], bad: [6] }) },
  { t: 'Three lives', p: 'Every wrong pet costs a heart. Lose all three and today’s game is over, so think before you place.',
    art: () => `<div class="cycle lives big"><i class="on">♥</i><i class="on">♥</i><i>♥</i></div>` },
  { t: 'Tap to play', p: 'Tap once for a ✕ to rule a tile out (tap again to remove it). Double-tap to place a pet: if it is right it stays, if it is wrong it becomes a red ✕ and costs a life. Pets and red ✕ are final; Undo and Clear only remove white ✕ notes.',
    art: () => {
      const t = (inner) => `<div class="cell" style="background:${COLORS[0]}">${inner}</div>`;
      return `<div class="cycle">${t('')}<b>›</b>${t(X_SVG)}<b>2×</b>${t(pet(S.me?.avatar || 0))}</div>`;
    } },
  { t: 'Four puzzles every day', p: 'Two modes, four boards. <b>Score Attack</b>: three boards a day, Easy 6×6, Moderate 8×8 and Hard 10×10, each with its own leaderboard. Wrong pets and hints lower your score, and the highest score wins. <b>Time Attack</b>: one board, race the clock. Wrong pets and hints add seconds, and the fastest time wins. In both modes the clock keeps running if you leave the app, so tap Pause to stop it.',
    art: () => `<div class="modes2"><div class="m level">${pet(5)}<b>Score Attack</b><span>850 pts</span></div><div class="m time">${pet(3)}<b>Time Attack</b><span>1:45</span></div></div>` },
  { t: 'Stuck? Ask for a hint', p: 'A hint shows the next logical step on the board: squares to cross out (green ✕) or the one square left for a pet. Tap Apply to do it. Crossing out around pets you have placed is free; other hints cost 75 points in Score Attack or 30 seconds in Time Attack, at most once per pet.',
    art: () => {
      // a pet at row 1, column 2 rules out its row, column, colour and every touching square
      const p = 1, ruled = [];
      for (let i = 0; i < 16; i++) if (i !== p && (((i / 4) | 0) === 0 || i % 4 === 1 || DEMO.reg[i] === DEMO.reg[p] || (Math.abs(((i / 4) | 0) - 0) <= 1 && Math.abs((i % 4) - 1) <= 1))) ruled.push(i);
      return mini({ pets: [p], ruled, out: ruled });
    } },
  { t: 'Keep your progress', p: 'Your streak and results are stored in this browser, so clearing its site data would wipe them. Open the <b>Me</b> tab and tap <b>Sign in with Google</b> to keep them. On a new phone or after a clear, tap <b>Already played? Sign in with Google</b> on the first screen to get your results back. Open Petdoku in Chrome or Safari: Google sign-in does not work inside other apps.',
    art: () => `<div class="modes2"><div class="m level">${pet(S.me?.avatar || 0)}<b>Progress saved</b><span>with Google</span></div></div>` },
];
function howTo() {
  if ($('.howto')) return;
  let i = 0;
  const el = document.createElement('div');
  el.className = 'howto'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'How to play');
  document.body.append(el);
  const layer = addLayer(() => close());
  const draw = () => {
    const s = HOW[i], last = i === HOW.length - 1;
    el.innerHTML = `<button class="skip" data-skip>${last ? '' : 'Skip'}</button>
      <div class="hslide"><div class="art">${s.art()}</div><h2>${s.t}</h2><p>${s.p}</p></div>
      <div class="dots">${HOW.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <button class="btn block" data-next>${last ? 'Let’s play' : 'Next'}</button>`;
  };
  const close = () => { ls.set('purr:seenHowTo', 1); el.remove(); removeLayer(layer); };
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-skip]')) close();
    if (e.target.closest('[data-next]')) { if (i === HOW.length - 1) close(); else { i++; draw(); } }
  });
  draw();
}

if (location.search.includes('demo')) window.__game = () => G; // debug hook for demo mode only
boot();
