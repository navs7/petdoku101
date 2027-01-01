// Petdoku Mystery, the page at /mystery: screens, board, hints, results, leaderboard.
// The rules, clue wording and deduction engine are in mystery-rules.js; the drawings in mystery-art.js.
import { levelFor, dateKey, parseKey, addDays, fmtTime } from './puzzle.js';
import { pet, mountSprite } from './pets.js';
import { seasonFor, greeting, applySeason, activeSeason, celebrate } from './season.js';
import { createBackend, MYSTERY, ls, liveStreak } from './backend.js';
import { $, $$, app, esc, ico, I, NO_PLAYER, fmtDate, toast, buzz, nav, addLayer, removeLayer, dropKind, sheet, darkNow, applyTheme, runner, shareSheet, toggleTheme, onboarding, slides, house, TEST_HOST, banners, bindBanners } from './ui.js';
import { compare, mePage, linkGoogle, unlocked, levelOf, forgetEntries, seasonRecap, lifeBanner, SEASON_SLIDE } from './stats.js';
import { filters, bindFilters, isSum, periodBar, step, totals, forgetTotals, champBanners, bindChampions } from './champs.js';
import { periodOf, seasonBadges, extraLife } from './periods.js';
import { isMissing } from './compare.js';
import * as M from './mystery-rules.js';
import { furniture, pieceArt, FLOORS, labelCell } from './mystery-art.js';
import { intro } from './mystery-intro.js';

const START = '2026-12-25';  // first board; days before today are practice
const LAUNCH = '2027-01-01'; // first day with leaderboards
const LEVELS = Object.keys(M.MYSTERY_LEVELS), COST = 75;
const DEMO = new URLSearchParams(location.search).has('demo');

const S = { be: null, me: null, tab: 'home', today: dateKey(), rank: { tab: 'easy', date: dateKey() } };
let G = null, timer = null, loading = 0;
const inGame = () => !!G || nav.layers.some((l) => l.kind === 'game');
const histKey = () => 'purr:myst:hist:' + S.me.uid;
const hist = () => ls.get(histKey(), {});
const recOf = (date, lv) => hist()[date]?.[lv];
const saveRec = (date, lv, rec) => { const h = hist(); (h[date] ||= {})[lv] = rec; ls.set(histKey(), h); };
const gameKey = (date, lv) => `purr:myst:game:${S.me.uid}:${lv}:${date}`;
// Set when the player gives up on a ranked day: { ms }. The next day the case is open again, as practice.
const quitKey = (date, lv) => `purr:myst:quit:${S.me.uid}:${lv}:${date}`;
const quitOf = (date, lv) => (date === S.today ? ls.get(quitKey(date, lv)) : null);
const lvName = (lv) => { const { name, size } = M.MYSTERY_LEVELS[lv]; return `${name} ${size}×${size}`; };
const GAMES = LEVELS.map((lv) => [lv, M.MYSTERY_LEVELS[lv].name]);
const many = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`;
const SHARE_ICO = ico(I.share, 'width="20" height="20" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"');

// ---------------- boards ----------------
let bank;
async function boardOf(date, lv) {
  bank ||= fetch('/mystery.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))));
  try { return M.withOwner(M.unpack((await bank)[lv][levelFor(date) - 1]), S.me.avatar || 0); } catch (e) { bank = null; throw e; }
}

// ---------------- results ----------------
const inFlight = new Set();
async function send(date, lv, rec) {
  const id = `${date}_${lv}`;
  const { level, score, sortKey, ms, mistakes, hints, stars } = rec;
  inFlight.add(id);
  try { S.me = await S.be.submit(id, { date, level, diff: lv, score, sortKey, ms, mistakes, hints, stars, avatar: S.me.avatar || 0, at: Date.now() }); }
  catch (e) { if (e.message === 'already') await fetchResults(date); throw e; } // solved on another device first: that result counts
  finally { inFlight.delete(id); }
  const r = recOf(date, lv); if (r) saveRec(date, lv, { ...r, sent: true });
  forgetTotals(); forgetEntries();
}
// Ranked results that never reached the server are sent again; the rules accept about a day either side.
let resending = null;
function resend() {
  return (resending ||= (async () => {
    let added = 0;
    for (const date of [-2, -1, 0].map((n) => addDays(S.today, n))) for (const [lv, rec] of Object.entries(hist()[date] || {})) {
      if (rec.practice || rec.sent || inFlight.has(`${date}_${lv}`)) continue;
      try { await send(date, lv, rec); added++; } catch (e) { if (e.message !== 'already') console.warn('Result not sent', date, lv, e); }
    }
    if (!added) return;
    toast(`${added} missing ${added === 1 ? 'result' : 'results'} added to the leaderboard`, 5000);
    if (!inGame() && !$('.scrim') && !$('.howto')) go(S.tab);
  })().finally(() => { resending = null; }));
}
// This browser holds fewer ranked results than the server counted (new device, cleared data, played elsewhere): fetch
// them all, so the Me page is right and a solved board is not offered again.
const restore = async () => { if (isMissing(hist(), S.me.solved)) await fetchResults(); };
async function fetchResults(from) {
  try {
    const got = await S.be.entriesOf(S.me.uid, from);
    ls.set(histKey(), M.mergeResults(hist(), got, levelFor)); // history read after the wait: another tab may have added a result
  } catch (e) { console.warn('Past results could not be loaded', e); }
}

const signedIn = () => ls.set('purr:restore', S.me.uid); // Petdoku then loads this player's history on its next start
const switched = async (p) => { S.me = p; signedIn(); await restore(); go('home'); }; // to the Google account's own player

// ---------------- boot ----------------
applyTheme(localStorage.getItem('purr:theme'));
const PREVIEW = new URLSearchParams(location.search).get('season');
const refreshSeason = () => applySeason(PREVIEW || seasonFor(S.today));
async function boot() {
  mountSprite(); refreshSeason();
  app.innerHTML = `<div class="loader">${runner('Opening the case files…')}</div>`;
  try { S.be = await createBackend(MYSTERY); S.me = await S.be.init(); } catch (e) {
    console.error(e);
    app.innerHTML = `<main class="screen onb"><div class="brand">${pet(0)}Petdoku Mystery</div><h1>Can’t connect yet</h1>
      <p class="lede">We couldn’t reach the game server. Check your connection and retry.</p><button class="btn block" onclick="location.reload()">Retry</button></main>`;
    return;
  }
  const start = async () => { await restore(); go('home'); resend(); };
  if (S.be.back === 'in' && S.me) signedIn();
  if (S.me) await start();
  else onboarding(S.be, { brand: 'Petdoku Mystery', title: 'Who took the treats?', lede: 'Read the clues, work out where every pet was, and catch the thief. Three new cases every day.' }, async (p, back) => { S.me = p; if (back) signedIn(); await start(); });
  if (S.be.back === 'link') toast('Progress saved to your Google account');
  else if (S.be.back === 'in' && !S.me) toast(NO_PLAYER, 6000);
  addEventListener('online', () => { if (S.me) resend(); });
  // As in Petdoku, leaving the page does not stop the clock: only the player does.
  document.addEventListener('visibilitychange', () => {
    S.today = dateKey(); refreshSeason();
    if (document.hidden) return persist();
    if (S.me) resend();
    if (G) tick(); else if (!inGame() && S.me && !$('.scrim')) go(S.tab);
  });
  setInterval(() => {
    const c = $('#cd'); if (c) c.textContent = untilMidnight();
    else if (S.me && !inGame() && !$('.scrim') && !$('.howto')) untilMidnight(); // a new day also redraws the other tabs
  }, 1000);
}
function untilMidnight() {
  const n = new Date(), s = Math.floor((new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n) / 1000), p = (x) => String(x).padStart(2, '0');
  if (dateKey(n) !== S.today) { S.today = dateKey(n); refreshSeason(); }
  if (S.today !== S.drawn && !inGame() && !$('.scrim')) go(S.tab); // with a popup open: as soon as it closes
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

function go(tab) {
  clearInterval(timer); G = null; loading++; S.tab = tab; S.today = S.drawn = dateKey(); // drawn: the day on screen
  refreshSeason(); document.body.classList.remove('playing');
  $$('.burst').forEach((e) => e.remove());
  dropKind('game'); dropKind('hint');
  if (tab === 'home') dropKind('tab'); else if (!nav.layers.some((l) => l.kind === 'tab')) addLayer(() => go('home'), 'tab');
  const view = { home, days, ranks, me }[tab]();
  app.innerHTML = `<main class="screen">${view.html}</main>
    <nav class="nav" aria-label="Main">${[['home', 'Play', I.home], ['days', 'Calendar', I.cal], ['ranks', 'Ranks', I.trophy], ['me', 'Me', I.user]]
      .map(([k, l, d]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${ico(d)}${l}</button>`).join('')}</nav>`;
  $('.nav').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
  scrollTo(0, 0);
  view.bind($('.screen'));
  if (tab === 'home' && !$('.intro')) firstHowTo();
}
const firstHowTo = () => { if (!ls.get('purr:myst:seenHowTo')) howTo(() => setTimeout(practiceTip, 400)); }; // once How to play has slid away
// New players, once: where to practise.
function practiceTip() {
  if (S.tab !== 'home' || inGame() || $('.scrim')) return;
  const s = sheet(`<div class="ptip"><i aria-hidden="true">${ico(I.cal)}</i><h2>Want to practise first?</h2>
    <p class="sub">Open the <b>Calendar</b> tab and pick a past day. Practice does not count for ranks, points or your streak.</p>
    <button class="btn block" data-cal>Open the calendar</button><button class="btn ghost block" data-close>Play today’s cases</button></div>`);
  s.addEventListener('click', (e) => { if (e.target.closest('[data-cal]')) { s.remove(); go('days'); } });
}

// ---------------- home ----------------
// A level on a day: its result, if solved, and one word for its state.
const levelState = (date, lv) => { const d = recOf(date, lv); return { d, word: d ? 'Solved' : quitOf(date, lv) ? 'Gave up' : ls.get(gameKey(date, lv)) ? 'Resume' : 'Play' }; };
const levelRow = (date) => (lv) => {
  const { d, word } = levelState(date, lv);
  return `<button class="lvl ${lv} ${d ? 'done' : ''}" data-lv="${lv}"><b>${M.MYSTERY_LEVELS[lv].name}</b><span>${lvName(lv).split(' ')[1]} · ${M.MYSTERY_LEVELS[lv].size} pets</span><em>${d ? '★ ' + d.score + ' pts' : word === 'Play' ? 'Play · from ' + M.MYSTERY_LEVELS[lv].base + ' pts' : word}</em></button>`;
};
// Home: each level is a case folder. Its photos stay dark until the case is solved.
const LEVEL_CARD = { easy: ['Simple clues. A good warm-up.', [1, 7]], moderate: ['One clue leads to the next.', [3, 4]], hard: ['Nine pets. Think it through.', [6, 5]] };
const GLASS = '<svg class="glass" viewBox="0 0 64 64" aria-hidden="true"><circle cx="26" cy="26" r="18"/><path d="M40 40l17 17"/></svg>';
const levelCard = (date) => (lv) => {
  const { name, size } = M.MYSTERY_LEVELS[lv], { d, word } = levelState(date, lv), [text, pets] = LEVEL_CARD[lv], stamp = d || word === 'Gave up' ? word : '';
  return `<button class="file ${lv} ${d ? 'done' : ''}" data-lv="${lv}"><span class="ftab">${size}×${size} · ${size} pets</span>
    <span class="fbody"><span class="photos" aria-hidden="true">${pets.map((k) => `<i>${pet(k)}</i>`).join('')}</span>${stamp ? `<span class="stamp ${d ? '' : 'open'}">${stamp}</span>` : ''}
      <b class="fname">${name}</b><span class="ftext">${d ? `${'★'.repeat(d.stars)}${'☆'.repeat(3 - d.stars)} in ${fmtTime(d.ms)}` : text}</span>
      <span class="frow"><span class="fgo">${d ? 'See result' : stamp ? 'See solution' : word}</span>${d ? `<span class="fscore">${d.score} pts</span><span class="cshare" role="button" tabindex="0" data-share-lv="${lv}" aria-label="Share ${name} result">${SHARE_ICO}</span>` : ''}</span></span></button>`;
};

function home() {
  const t = S.today, H = hist(), week = [...Array(7)].map((_, i) => addDays(t, i - 6));
  return {
    html: `<div class="night"><div class="top"><div class="brand">${GLASS}Petdoku Mystery</div>
        <div class="chips"><span class="chip" title="Day streak">${ico(I.flame)}${liveStreak(S.me)}</span>
          <button type="button" class="chip chip-ic" id="theme" aria-label="${darkNow() ? 'Switch to light theme' : 'Switch to dark theme'}" title="${darkNow() ? 'Light theme' : 'Dark theme'}">${ico(darkNow() ? I.sun : I.moon)}</button></div></div>
      <div class="hello"><small>${fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' })} · Case ${levelFor(t)} of 365</small><h1>Who took the treats?</h1>${activeSeason() ? `<p class="greet">${greeting(activeSeason(), t)}</p>` : ''}</div>
      <p class="sub">Use the clues to place every pet. The thief was alone in a room with the owner of the treats.</p>
      ${house(S.me.avatar || 0)}</div>
      <div id="news">${banners(champBanners(t, LAUNCH, GAMES), [lifeBanner(rows(), t, KIT.life)].filter(Boolean))}</div><div class="files">${LEVELS.map(levelCard(t)).join('')}</div>
      <div class="sec"><h3>This week</h3><span>${S.me.totalPoints || 0} pts all-time</span></div>
      <div class="week">${week.map((d) => `<div class="wd ${d === t ? 'today' : ''}">${fmtDate(d, { weekday: 'short' })}<b>${parseKey(d).getDate()}</b><i>${LEVELS.map((lv) => `<em class="l ${H[d]?.[lv] ? 'on' : ''}"></em>`).join('')}</i></div>`).join('')}</div>
      <p class="next">Next cases in <b id="cd">${untilMidnight()}</b></p>
      <p class="links"><button class="link" data-how>How to play</button><a class="link" href="/${DEMO ? '?demo' : ''}">Play Petdoku</a></p>`,
    bind(el) {
      bindBanners(el);
      bindChampions(el, { be: S.be, today: t, me: S.me.uid, id: 'myst', games: GAMES, recap: (p) => seasonRecap(rows(), p, KIT) });
      $('#theme', el).addEventListener('click', (e) => toggleTheme(e.currentTarget));
      const shareLv = (b) => shareSheet(shareText(t, b.dataset.shareLv, recOf(t, b.dataset.shareLv)));
      el.addEventListener('keydown', (e) => { // the share control sits inside the card button, so give it its own keys
        const b = e.target.closest('[data-share-lv]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); shareLv(b); }
      });
      el.addEventListener('click', (e) => { const sh = e.target.closest('[data-share-lv]'); if (sh) return shareLv(sh); const b = e.target.closest('[data-lv]'); if (b) open(t, b.dataset.lv); if (e.target.closest('[data-how]')) howTo(); });
    },
  };
}
const open = (date, lv) => { const d = recOf(date, lv); if (d) resultSheet(date, lv, d, true); else startGame(date, lv); };

// ---------------- calendar ----------------
function days() {
  const H = hist(), first = parseKey(START), last = parseKey(S.today), out = [];
  for (let y = first.getFullYear(), m = first.getMonth(); new Date(y, m, 1) <= last; m++) {
    const n = new Date(y, m + 1, 0).getDate(), a = new Date(y, m, 1);
    let cells = '<span></span>'.repeat((a.getDay() + 6) % 7);
    for (let d = 1; d <= n; d++) {
      const k = dateKey(new Date(y, m, d)), r = H[k] || {}, off = k > S.today || k < START;
      cells += `<button class="day ${k === S.today ? 'today' : ''} ${off ? 'future' : ''} ${LEVELS.every((lv) => r[lv]) ? 'full' : ''}" ${off ? 'disabled' : ''} data-d="${k}" aria-label="${fmtDate(k)}">${d}<i>${LEVELS.map((lv) => `<em class="l ${r[lv] ? 'on' : ''}"></em>`).join('')}</i></button>`;
    }
    out.unshift(`<section class="month"><h3>${a.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3><div class="mgrid">${cells}</div></section>`); // newest first
  }
  return {
    html: `<h1 class="title">Calendar</h1><p class="sub">New cases every day since 25 December 2026. Tap a past day to practise it. Practice does not count for points or streaks.</p>${out.join('')}`,
    bind(el) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-d]'); if (!b) return;
        const k = b.dataset.d, s = sheet(`<h2>${fmtDate(k, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><p class="sub">Case ${levelFor(k)}${k < S.today ? ' · practice' : ''}</p><div class="pick">${LEVELS.map(levelRow(k)).join('')}</div>`);
        s.addEventListener('click', (ev) => { const l = ev.target.closest('[data-lv]'); if (l) { s.remove(); open(k, l.dataset.lv); } });
      });
    },
  };
}

// ---------------- leaderboard ----------------
function ranks() {
  const R = S.rank, min = LAUNCH < S.today ? LAUNCH : S.today;
  R.at = S.today; // the period shown is the one holding this day
  return {
    html: `<h1 class="title">Leaderboard</h1>
      ${filters(GAMES, R.tab)}
      <div id="db"></div><div class="rows" id="rows"></div>`,
    bind(el) {
      let seq = 0, list = [];
      const load = async () => {
        const token = ++seq, rows = $('#rows', el), all = isSum(R.tab), p = all && R.tab !== 'all' ? periodOf(R.tab, R.at) : null; // all: a list that adds up points
        if (R.date < min) R.date = min; if (R.date > S.today) R.date = S.today;
        $('#db', el).innerHTML = all && R.tab !== 'all' ? periodBar(p, min, S.today) : all ? '<p class="sub">Total points from every ranked case. Tap a player to compare.</p>' : `<div class="datebar"><button class="iconbtn" data-dd="-1" aria-label="Previous day" ${R.date <= min ? 'disabled' : ''}>${ico(I.back)}</button>
          <div><b>${R.date === S.today ? 'Today' : fmtDate(R.date)}</b><small>Case ${levelFor(R.date)} · ${lvName(R.tab)}</small></div>
          <button class="iconbtn" data-dd="1" aria-label="Next day" ${R.date >= S.today ? 'disabled' : ''}>${ico(I.fwd)}</button></div>`;
        rows.innerHTML = '';
        if (all && R.tab !== 'all' && !p) return; // no season yet
        const wait = setTimeout(() => { if (token === seq) rows.innerHTML = runner(); }, 150);
        try {
          const got = p ? await totals(S.be, p) : all ? await S.be.season() : await S.be.board(`${R.date}_${R.tab}`);
          if (token !== seq) return;
          list = got;
          rows.innerHTML = got.length ? got.map((u, i) => `<${all && u.uid === S.me.uid ? 'div' : 'button'} class="row ${u.uid === S.me.uid ? 'me' : ''}" ${!all ? `data-row="${i}" aria-expanded="false"` : u.uid === S.me.uid ? '' : `data-cmp="${i}"`} style="animation-delay:${Math.min(i, 7) * 30}ms"><span class="rk">${i + 1}</span>${pet(u.avatar)}<span class="nm">@${esc(u.username)}<small>${p ? `${u.games} solved` : all ? `${u.solved} solved · ${u.streak} day streak` : `${fmtTime(u.ms)} · ${u.mistakes ? many(u.mistakes, 'wrong answer') : 'first try'}${u.hints ? ' · ' + many(u.hints, 'hint') : ''}`}</small></span><span class="val">${p ? u.points : all ? u.totalPoints : u.score}</span></${all && u.uid === S.me.uid ? 'div' : 'button'}>`).join('')
            : `<div class="empty">${pet(4)}<p>No one has finished yet.<br>Be the first on the board.</p></div>`;
        } catch { if (token === seq) rows.innerHTML = '<div class="empty"><p>Could not load the scores. Check your connection.</p><button class="btn ghost" data-again>Try again</button></div>'; }
        finally { clearTimeout(wait); }
      };
      el.addEventListener('click', (e) => {
        const dp = e.target.closest('[data-dp]'), d = e.target.closest('[data-dd]'), r = e.target.closest('[data-row]'), c = e.target.closest('[data-cmp]');
        if (c) compare(S, list[+c.dataset.cmp], { games: GAMES, clean: 'Solved on the first try' });
        else if (dp) { R.at = step(periodOf(R.tab, R.at), +dp.dataset.dp); load(); } else if (d) { R.date = addDays(R.date, +d.dataset.dd); load(); } else if (e.target.closest('[data-again]')) load();
        else if (r) { const u = list[+r.dataset.row], was = r.getAttribute('aria-expanded') === 'true'; $$('.calc', el).forEach((c) => c.remove()); $$('[data-row]', el).forEach((x) => x.setAttribute('aria-expanded', 'false')); if (!was) { r.insertAdjacentHTML('afterend', calcHtml(R.tab, u)); r.setAttribute('aria-expanded', 'true'); if (u.uid !== S.me.uid) r.nextElementSibling.insertAdjacentHTML('afterbegin', `<div class="cfr"><button type="button" class="cmpbtn" data-cmp="${r.dataset.row}">${ico(I.friends)}Compare with @${esc(u.username)}</button></div>`); } }
      });
      bindFilters(el, (k) => { R.tab = k; R.at = S.today; load(); });
      load();
    },
  };
}
function calcHtml(lv, r) {
  const { lines, total } = M.mysteryParts(lv, r);
  return `<dl class="calc">${lines.map(([l, v], i) => `<div><dt>${l}${i === 1 ? ' · ' + fmtTime(r.ms) : ''}</dt><dd class="${v < 0 ? 'cut' : i ? 'add' : ''}">${!i ? v : v < 0 ? '−' + -v : '+' + v}</dd></div>`).join('')}<div class="sum"><dt>Score</dt><dd>${total}</dd></div></dl>`;
}

// ---------------- me ----------------
// Ranked results, from this browser's history (restore() keeps it complete).
const rows = () => Object.entries(hist()).flatMap(([date, d]) => LEVELS.filter((lv) => d[lv] && !d[lv].practice).map((game) => ({ ...d[game], date, game })));
// This game's words on the Me page and in the season recap.
const KIT = { brand: 'Petdoku Mystery', url: location.origin + '/mystery', games: GAMES, clean: 'Spotless', wrong: 'Wrong answers',
  goals: { days: 'Solve on 20 days', clean: 'Solve 10 cases first try, without hints', hard: 'Solve 5 Hard cases' }, guide: 'Rules, clues, hints and seasons',
  life: { name: 'Free wrong answer', title: 'New season, new free answers', start: 'Solve on 10 days in a row for a free wrong answer in every case the next day.', tomorrow: 'Come back tomorrow for a free wrong answer in every case.', today: 'Your first wrong answer in each case is free, today only.' } };
const clean = (l) => l.filter((r) => !r.mistakes && !r.hints).length;
const TITLES = ['Rookie', 'Snoop', 'Lookout', 'Sleuth', 'Investigator', 'Detective', 'Sergeant', 'Inspector', 'Chief Inspector', 'Master Detective'];
function badges() { // emoji, name, how to earn, progress, goal. Keep the number a multiple of four.
  const all = rows(), hard = all.filter((r) => r.game === 'hard'), { solved = 0, bestStreak: best = 0, totalPoints: xp = 0 } = S.me;
  const day = Math.max(0, ...Object.values(hist()).map((d) => LEVELS.filter((lv) => d[lv] && !d[lv].practice).length));
  return [
    ['🔍', 'First case', 'Solve your first ranked case', solved, 1],
    ['🗂️', 'Case files', 'Solve 25 cases', solved, 25],
    ['🕵️', 'Private eye', 'Solve 100 cases', solved, 100],
    ['🏛️', 'Hall of fame', 'Solve 365 cases', solved, 365],
    ['📅', 'On the trail', 'Reach a 7-day streak', best, 7],
    ['🌙', 'Night watch', 'Reach a 14-day streak', best, 14],
    ['🔦', 'Stakeout', 'Reach a 30-day streak', best, 30],
    ['🧱', 'Never off duty', 'Reach a 100-day streak', best, 100],
    ['💎', 'Sharp mind', 'Solve 5 cases first try, without hints', clean(all), 5],
    ['🧠', 'Mastermind', 'Solve 25 cases first try, without hints', clean(all), 25],
    ['⚡', 'Quick thinker', 'Solve any case in under 2 minutes', all.some((r) => r.ms < 120000) ? 1 : 0, 1],
    ['🐆', 'Hot pursuit', 'Solve a Hard case in under 8 minutes', hard.some((r) => r.ms < 480000) ? 1 : 0, 1],
    ['🔩', 'Tough cookie', 'Solve 10 Hard cases first try, without hints', clean(hard), 10],
    ['🏔️', 'Hard case', 'Solve 25 Hard cases', hard.length, 25],
    ['🎪', 'Full docket', 'Solve all three cases in one day', day, 3],
    ['🚀', 'Top brass', 'Reach level 10', levelOf(xp), 10],
    ...seasonBadges(all, 'case'),
  ];
}
const earned = () => badges().filter((b) => b[3] >= b[4]);
function me() {
  const H = hist();
  return mePage(S, {
    badges: badges(), seenKey: 'purr:myst:badges:' + S.me.uid, ranks: TITLES, rows: rows(), mark: '🔍', kit: KIT, go, howTo, switched,
    played: (k) => Object.values(H[k] || {}).some((r) => !r.practice),
    petNote: '<p class="sub">Your pet is the same in Petdoku.</p>',
  });
}

// ---------------- game ----------------
// G.pos: square per pet or null. G.notes: squares noted per pet. G.x: squares crossed out by the player.
// G.out: squares ruled out per pet by hints (what the engine has already explained).
// Placements can be wrong, so nothing here is judged until Submit or a hint.
const MAX_MS = 86400000, DOUBLE_MS = 350;
function tick() {
  if (!G || G.done) return;
  const now = Date.now();
  if (!G.paused) G.ms = Math.min(MAX_MS, G.ms + Math.max(0, now - G.last));
  G.last = now;
  const t = $('#tm'); if (t) t.textContent = fmtTime(G.ms);
}
const board = () => ({ pos: G.pos, notes: G.notes, x: G.x });
function persist() {
  if (!G || G.done) return;
  tick();
  const { ms, paused, mistakes, hints, hintPaid, badPaid, out, wrong, free, sel } = G;
  ls.set(gameKey(G.date, G.lv), { ...board(), ms, at: G.last, paused, mistakes, hints, hintPaid, badPaid, out, wrong, free, sel });
}
async function startGame(date, lv) {
  dropKind('game'); addLayer(quitGame, 'game');
  document.body.classList.add('playing');
  app.innerHTML = `<div class="loader">${runner('Opening the case…')}</div>`;
  const token = ++loading;
  let p; try { p = await boardOf(date, lv); } catch (e) {
    console.warn(e); if (token !== loading) return;
    app.innerHTML = `<main class="screen onb"><h1>Case not loaded</h1><p class="lede">Check your connection and try again.</p><button class="btn block" id="rt">Retry</button><button class="btn ghost block" id="bk">Back</button></main>`;
    $('#rt').onclick = () => startGame(date, lv); $('#bk').onclick = () => go(S.tab);
    return;
  }
  if (token !== loading) return; // the player has gone back meanwhile
  const sv = ls.get(gameKey(date, lv)), ok = sv?.pos?.length === p.n, now = Date.now(), blank = () => p.sol.map(() => []);
  const away = ok && !sv.paused ? Math.max(0, now - sv.at) : 0;
  G = {
    p, date, lv, level: levelFor(date), practice: date !== S.today, undo: [], done: false, last: now, xm: false, pop: -1,
    pos: ok ? sv.pos : p.sol.map(() => null), notes: ok ? sv.notes : blank(), x: ok ? sv.x : [], out: ok ? sv.out : blank(),
    ms: ok ? Math.min(MAX_MS, sv.ms + away) : 0, paused: ok && sv.paused, mistakes: ok ? sv.mistakes : 0, hints: ok ? sv.hints : 0, hintPaid: ok ? sv.hintPaid : -1, badPaid: ok ? sv.badPaid : '', wrong: ok ? sv.wrong : '', free: ok && !!sv.free, sel: ok ? sv.sel : 0,
  };
  const quit = quitOf(date, lv);
  if (quit) { G.ms = quit.ms; G.paused = false; render(); drawPause(); return reveal(); }
  render(); drawPause(); persist();
  clearInterval(timer);
  timer = setInterval(() => { tick(); const s = Math.floor(Date.now() / 3000); if (G && !G.done && s !== G.saved) { G.saved = s; persist(); } }, 250);
}
function render() {
  const { p, lv } = G;
  app.innerHTML = `<main class="play myst">
    <div class="bar"><button class="iconbtn" data-act="back" aria-label="Back">${ico(I.back)}</button>
      <h2>${lvName(lv)}<small>Case ${G.level}${G.practice ? ' · practice' : ''}</small></h2>
      <button class="pausebtn" data-act="pause" id="pb"><i id="pi"></i><span><b id="tm">${fmtTime(G.ms)}</b><small id="pl"></small></span></button></div>
    <div class="board-wrap"><div class="scene" id="bd" style="--n:${p.n}"></div></div>
    <div class="hintmsg" id="hm" hidden></div>
    <div class="cards2" id="cd2"></div>
    <div class="hintbar" id="hb" hidden></div>
    <div class="tools six" id="tl"></div></main>`;
  paint();
  $('.play').addEventListener('click', (e) => {
    const c = e.target.closest('[data-i]'), k = e.target.closest('[data-pet]'), a = e.target.closest('[data-act]');
    if (a) act(a.dataset.act); else if (c) tap(+c.dataset.i); else if (k) pick(+k.dataset.pet);
  });
}
// Squares to outline for the selected pet: the room, furniture or placed pet its clue names. For "beside"
// and direction clues that is the thing named, not the squares where the clue would hold.
function focusOf(a) {
  const { p } = G, cs = M.parts(p.clues[a]), room = cs.find((c) => c[0] === 'in')?.[1], set = new Set();
  const objs = cs.flatMap((c) => (c[0] === 'or' ? [c[1][1], c[2][1]] : ['on', 'by', 'nby', 'only'].includes(c[0]) ? [c[1]] : []));
  p.obj.forEach((o, i) => { if (room != null && p.rooms[i] !== room) return; if (objs.length ? objs.includes(o) : room != null) set.add(i); });
  for (const c of cs) if ('nsew'.includes(c[0]) || c[0] === 'with') if (G.pos[c[1]] != null) set.add(G.pos[c[1]]);
  return { set, room };
}
// Pets that share a row or column with another placed pet. Shown only after a wrong Submit, until the board changes.
const clashes = () => { const { p, pos } = G; return new Set(pos.flatMap((i, a) => (i != null && pos.some((j, b) => b !== a && j != null && (M.rowOf(p, i) === M.rowOf(p, j) || M.colOf(p, i) === M.colOf(p, j))) ? [a] : []))); };
function paint() {
  const { p, pos, notes, x, sel, hv } = G, n = p.n, clash = G.wrong === pos.join() ? clashes() : new Set(), at = new Map(pos.flatMap((i, a) => (i == null ? [] : [[i, a]])));
  const rows = new Set([...at.keys()].map((i) => M.rowOf(p, i))), cols = new Set([...at.keys()].map((i) => M.colOf(p, i)));
  const foc = !hv && sel >= 0 ? focusOf(sel) : { set: new Set() }, ruled = new Set(hv ? hv.cells : sel >= 0 && pos[sel] == null ? G.out[sel] : []);
  const thief = G.gaveUp ? M.thiefOf(p) : -1;
  // one thick line around each group of outlined squares: a side is drawn only where the group ends
  const edge = (i) => [['l', i % n > 0, i - 1], ['r', i % n < n - 1, i + 1], ['u', true, i - n], ['d', true, i + n]].map(([k, inside, j]) => (inside && foc.set.has(j) ? '' : `;--${k}:1`)).join('');
  let b = '';
  for (let i = 0; i < n * n; i++) {
    const r = M.rowOf(p, i), c = M.colOf(p, i), who = at.get(i), [tint, pat] = FLOORS[p.names[p.rooms[i]]], can = M.standable(p, i), obj = M.OBJECTS[p.obj[i]]?.name;
    const taken = can && who == null && (rows.has(r) || cols.has(c)), noted = who == null ? notes.flatMap((l, a) => (pos[a] == null && l.includes(i) ? [a] : [])) : [];
    const cls = ['mc', pat, (r + c) % 2 && 'alt', c < n - 1 && p.rooms[i + 1] !== p.rooms[i] && 'wr', r < n - 1 && p.rooms[i + n] !== p.rooms[i] && 'wb', c === n - 1 && 'er', r === n - 1 && 'eb', taken && 'taken', foc.set.has(i) && 'foc', who != null && clash.has(who) && 'clash', who != null && (who === sel || who === thief) && 'mine', i === G.pop && 'pop', hv?.cell === i && 'target', who != null && G.done && !G.gaveUp && 'hop'].filter(Boolean).join(' ');
    const mark = ruled.has(i) && who == null ? '<i class="ro"></i>' : x.includes(i) && who == null ? '<i class="xx"></i>' : '';
    b += `<button class="${cls}" data-i="${i}" style="--tint:${tint}${foc.set.has(i) ? edge(i) : ''}" aria-label="Row ${r + 1} column ${c + 1}, ${M.roomName(p, p.rooms[i])}${obj ? ', ' + obj : ''}${who != null ? ', ' + M.petName(p, who) : ''}${can ? '' : ', blocked'}${mark ? ', crossed out' : ''}${noted.length ? ', notes ' + noted.map((a) => M.petName(p, a)).join(' ') : ''}">${furniture(p, i)}${who != null ? pet(p.pets[who]) : hv?.cell === i && hv.pet != null ? pet(p.pets[hv.pet], 'ghost') : mark}${!mark && noted.length ? `<span class="nt">${noted.map((a) => `<u class="${a === sel ? 'on' : ''}">${M.petName(p, a)[0]}</u>`).join('')}</span>` : ''}</button>`;
  }
  const names = p.names.map((_, k) => { const i = labelCell(p, k); return `<span class="rn ${foc.room === k ? 'on' : ''}" style="left:${(M.colOf(p, i) / n) * 100}%;top:${(M.rowOf(p, i) / n) * 100}%">${M.roomName(p, k)}</span>`; }).join('');
  $('#bd').classList.remove('no'); // or the redrawn pets would wobble again (see submit)
  $('#bd').innerHTML = b + names; G.pop = -1;
  const top = $('#cd2').scrollTop;
  $('#cd2').innerHTML = p.clues.map((c, a) => `<button class="clue ${a === sel ? 'sel' : ''} ${pos[a] != null ? 'in' : ''} ${clash.has(a) ? 'clash' : ''} ${c[0] === 'owner' ? 'own' : ''}" data-pet="${a}" aria-pressed="${a === sel}"><span class="who">${pet(p.pets[a])}<b>${M.petName(p, a)}</b><u aria-hidden="true">${pos[a] != null ? '✓' : M.petName(p, a)[0]}</u></span>${M.clueText(p, a)}</button>`).join('');
  $('#cd2').scrollTop = top;
  if (G.gaveUp) {
    $('#tl').innerHTML = `<p class="gaveup"><b>${M.petName(p, thief)} took the treats.</b> This is the answer. ${G.practice ? 'You can try again.' : 'No points today. Tomorrow you can practise this case from the calendar.'}</p>
      ${G.practice ? '<button class="btn ghost half" data-act="again">Try again</button>' : ''}<button class="btn ${G.practice ? 'half' : 'submit'}" data-act="back">Done</button>`;
    return;
  }
  const left = pos.filter((i) => i == null).length, count = `${n - left} of ${n} placed`, own = sel >= 0 && pos[sel] != null;
  $('#tl').innerHTML = `${own ? `<button class="tool take" data-act="remove" aria-label="Remove ${M.petName(p, sel)} from the board">${pet(p.pets[sel])}Remove</button>` : `<button class="tool ${G.xm ? 'on' : ''}" data-act="cross" aria-pressed="${G.xm}">${ico('<path d="M6 6l12 12M18 6L6 18"/>')}Cross</button>`}
    <button class="tool" data-act="undo">${ico(I.undo)}Undo</button><button class="tool" data-act="clear">${ico(I.eraser)}Clear</button>
    <button class="tool" data-act="hint">${ico(I.bulb)}Hint${G.hints ? `<b>${G.hints}</b>` : ''}</button><button class="tool" data-act="help"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17.5v.1"/></svg>Rules</button>
    <button class="tool" data-act="giveup">${ico('<path d="M5 21V4h12l-2 4 2 4H5"/>')}Give up</button>
    <button class="btn submit" data-act="submit" ${left ? 'disabled' : ''}>${left ? `${count} · ${left} left` : 'Submit'}</button>`;
}
function pick(a) {
  if (!G || G.paused || G.done || G.hv) return;
  G.sel = G.sel === a ? -1 : a; G.xm = false; G.lt = null; paint(); persist();
}
function setPaused(p) { if (!G || G.done || G.hv) return; tick(); G.paused = p; drawPause(); persist(); }
function drawPause() {
  const p = G.paused; $('.play').classList.toggle('off', p); $('.pause')?.remove();
  if (p) $('.board-wrap').insertAdjacentHTML('beforeend', `<div class="pause"><button class="btn" data-act="resume">${ico(I.play, 'width="18" height="18" fill="currentColor"')}Resume</button></div>`);
  $('#pi').innerHTML = ico(p ? I.play : I.pause); $('#pl').textContent = p ? 'Resume' : 'Pause'; $('#pb').setAttribute('aria-label', p ? 'Resume the game' : 'Pause the game');
}
function quitGame() { if (G && !G.done) { tick(); G.paused = true; persist(); } go(S.tab); }
// Every change to the board goes through here, so one Undo takes back exactly one change.
function change(f) { G.undo.push(JSON.stringify(board())); if (G.undo.length > 200) G.undo.shift(); f(); paint(); persist(); }
function act(a) {
  if (!G) return;
  if (G.hv) { if (a === 'hv-apply') endHint(true); else if (a === 'hv-close') endHint(false); else if (a === 'back') quitGame(); else if (a === 'pause') { endHint(false); setPaused(true); } return; }
  if (a === 'back') return quitGame();
  if (a === 'again') return startGame(G.date, G.lv);
  if (a === 'pause') return setPaused(!G.paused);
  if (a === 'resume') return setPaused(false);
  if (a === 'help') { if ($('.caught')) return; setPaused(true); return howTo(); }
  if (G.paused || G.done) return;
  if (a === 'cross') { G.xm = !G.xm; G.lt = null; paint(); }
  else if (a === 'undo') { const u = G.undo.pop(); if (!u) return toast('Nothing to undo'); Object.assign(G, JSON.parse(u)); G.lt = null; paint(); persist(); }
  else if (a === 'clear') { if (!G.x.length && !G.pos.some((i) => i != null) && !G.notes.some((l) => l.length)) return toast('The board is already clear'); if (confirm('Clear all pets, notes and crosses?')) change(() => { G.pos = G.pos.map(() => null); G.notes = G.notes.map(() => []); G.x = []; }); }
  else if (a === 'remove') { if (G.pos[G.sel] != null) change(() => { G.pos[G.sel] = null; }); }
  else if (a === 'giveup') askGiveUp();
  else if (a === 'hint') hint();
  else if (a === 'submit') submit();
}
const flip = (l, i) => (l.includes(i) ? l.filter((k) => k !== i) : [...l, i]);
// One tap: note for the selected pet (or a cross with the Cross tool). Two quick taps: place the pet.
// On a placed pet, one tap selects it and two take it off the board.
function tap(i) {
  if (!G || G.paused || G.done || G.hv) return;
  const { p, sel } = G, now = performance.now(), twice = G.lt && G.lt.i === i && now - G.lt.t < DOUBLE_MS, who = G.pos.indexOf(i);
  if (!M.standable(p, i)) return toast(`No pet can stand on a ${M.OBJECTS[p.obj[i]].name}`);
  if (who >= 0) {
    if (twice && G.lt.who === who) { G.lt = null; return change(() => { G.pos[who] = null; G.sel = who; }); }
    G.lt = { i, t: now, who }; G.sel = who; G.xm = false; paint(); return persist();
  }
  if (G.xm) return change(() => { G.x = flip(G.x, i); });
  if (sel < 0) return toast('Pick a pet from the clues first');
  if (twice && G.lt.who === undefined) {
    const u = G.undo[G.undo.length - 1]; if (u && G.lt.noted) Object.assign(G, JSON.parse(G.undo.pop())); // take back the first tap's note
    G.lt = null; buzz(12);
    return change(() => { G.pos[sel] = i; G.x = G.x.filter((k) => k !== i); G.pop = i; G.sel = -1; });
  }
  const noted = G.pos[sel] == null; // a pet already on the board moves on a double tap, but takes no notes
  G.lt = { i, t: now, noted };
  if (!noted) { const lt = G.lt; setTimeout(() => { if (G?.lt === lt) toast(`Double tap to move ${M.petName(p, sel)} here, or tap Remove`); }, DOUBLE_MS); }
  if (noted) change(() => { G.notes[sel] = flip(G.notes[sel], i); G.x = G.x.filter((k) => k !== i); });
}

// ---- hint ----
// First any pet in the wrong place, then the engine's next step from the pets that are right and what
// earlier hints ruled out. The player's notes and crosses are never used. A step is charged once per pet
// placed; pointing out a wrong pet costs once per pet and square, or guessing and asking would be free.
function hint() {
  const { p, pos } = G, bad = pos.findIndex((i, a) => i != null && i !== p.sol[a]);
  let msg, cells = [], cell = null, who = null, step = null, paid = false;
  if (bad >= 0) { msg = `${M.petName(p, bad)} is in the wrong place.`; cell = pos[bad]; const key = `${bad}@${cell}`; paid = G.badPaid.split(' ').includes(key); if (!paid) G.badPaid += ' ' + key; }
  else {
    const st = M.newState(p); st.pos = [...pos]; st.out = G.out.map((l) => new Set(l));
    step = M.nextStep(p, st); if (!step) return toast('Every pet is in the right place. Submit!');
    msg = M.stepText(p, step);
    if (step.pet != null && step.cell != null) { cell = step.cell; who = step.pet; } else { cells = [...new Set(step.out.map(([, i]) => i))]; cell = step.cell ?? null; }
    const right = pos.filter((i) => i != null).length; paid = G.hintPaid === right; G.hintPaid = right;
  }
  if (!paid) G.hints = Math.min(M.MAX_HINTS, G.hints + 1);
  persist();
  G.hv = { bad, step, cells, cell, pet: who, layer: addLayer(() => endHint(false), 'hint') };
  const pets = step?.out ? [...new Set(step.out.map(([a]) => a))] : [];
  $('#hm').innerHTML = `<button class="hclose" data-act="hv-close" aria-label="Close hint">✕</button><small>${paid ? 'Hint · already counted' : `Hint used · −${COST} pts`}</small><p>${msg}</p>${pets.length ? `<div class="hpets">Crossed squares are out for ${pets.map((a) => pet(p.pets[a])).join('')}</div>` : ''}`;
  $('#hb').innerHTML = `<button class="btn" data-act="hv-apply">${bad >= 0 ? 'Take it off the board' : who != null ? 'Place it' : 'Got it'}</button>`;
  $('#hm').hidden = $('#hb').hidden = false; $('#tl').hidden = $('#cd2').hidden = true;
  paint();
}
function endHint(apply) {
  const hv = G?.hv; if (!hv) return;
  G.hv = null; removeLayer(hv.layer);
  $('#hm').hidden = $('#hb').hidden = true; $('#tl').hidden = $('#cd2').hidden = false;
  if (!apply) return paint();
  if (hv.bad >= 0) change(() => { G.pos[hv.bad] = null; G.sel = hv.bad; });
  else if (hv.pet != null) change(() => { G.pos[hv.pet] = hv.cell; G.x = G.x.filter((k) => k !== hv.cell); G.pop = hv.cell; });
  else {
    for (const [a, i] of hv.step.out) { if (!G.out[a].includes(i)) G.out[a].push(i); G.notes[a] = G.notes[a].filter((k) => k !== i); }
    paint(); persist();
  }
}

// ---- submit ----
async function submit() {
  const { p, pos, date, lv } = G;
  if (pos.some((i) => i == null)) return;
  if (pos.join() !== p.sol.join()) {
    const again = G.wrong === pos.join(); G.wrong = pos.join(); // the same answer twice costs once
    // on the day after a 10-day streak the first wrong answer is free: `free` marks it as used, and it is not counted
    const saved = !again && !G.free && !G.practice && extraLife(rows(), date)?.when === 'today';
    if (saved) G.free = true; else if (!again) G.mistakes = Math.min(M.MAX_WRONG, G.mistakes + 1);
    persist(); paint(); buzz(60);
    void $('#bd').offsetWidth; $('#bd').classList.add('no');
    return notQuite(again, saved);
  }
  tick(); G.done = true; clearInterval(timer); G.sel = -1; paint(); buzz([20, 40, 20]);
  caught(p);
  localStorage.removeItem(gameKey(date, lv));
  const ms = Math.round(G.ms), r = M.scoreMystery(lv, { ms, mistakes: G.mistakes, hints: G.hints });
  const rec = { ...r, ms, mistakes: G.mistakes, hints: G.hints, level: G.level, practice: G.practice }, solved = G, t0 = performance.now();
  const had = new Set(earned().map((b) => b[1]));
  saveRec(date, lv, rec);
  // The result sheet does not wait for the server: a slow network would leave the board standing still.
  const sending = rec.practice ? null : send(date, lv, rec).catch((e) => toast(e.message === 'already' ? 'Already ranked for this case. Your first result counts.' : 'Not sent yet. Open the game online today to rank it.', 5000))
    .then(() => earned().filter((b) => !had.has(b[1])));
  setTimeout(() => { if (G !== solved && inGame()) return; resultSheet(date, lv, rec, false, p, sending); }, CAUGHT_MS - (performance.now() - t0));
}
// The solve animation: the pets hop, the lights go down, the magnifying glass finds the thief, the stamp lands. Nothing repaints the board any more.
const CAUGHT_MS = 2500; // then the result sheet opens
function caught(p) {
  const n = p.n, at = p.sol[M.thiefOf(p)], r = (at / n) | 0, c = at % n, low = r >= n / 2, right = c >= n / 2, bd = $('#bd');
  p.sol.forEach((i) => { const el = bd.querySelector(`[data-i="${i}"]`); el.classList.add('joy'); el.style.setProperty('--d', (((i / n) | 0) / n * .4).toFixed(2) + 's'); });
  const turn = right ? (low ? 180 : 90) : low ? -90 : 0; // the handle points to the middle, so it is not cut off
  bd.insertAdjacentHTML('beforeend', `<div class="caught" style="--x:${(c + .5) / n * 100}%;--y:${(r + .5) / n * 100}%;--r:${Math.round(bd.clientWidth / n * .78)}px;--t:${turn}deg"><i></i><b></b><p class="${low ? 'up' : ''}" role="status">Case closed!</p></div>`);
  setTimeout(() => { if ($('.caught')) celebrate(); }, 1350); // as the stamp lands, unless the player has left
}

// Every pet wobbles, not only the wrong ones: which pet is wrong is never given away for free.
function notQuite(again, saved) { // saved: the extra life paid for it
  const { p, mistakes } = G, clash = clashes().size;
  const s = sheet(`<div class="nope"><div class="nopets" aria-hidden="true">${p.pets.slice(0, -1).map((x, k) => `<i style="--k:${k}">${pet(x)}</i>`).join('')}</div>
    <div class="nome">${pet(p.pets[p.n - 1])}${again ? '' : `<em>${saved ? 'Free' : '−' + COST}</em>`}</div>
    <h2>${again ? 'Same answer as before' : ['The thief got away!', 'Still not right!', 'Not this time!'][Math.max(0, mistakes - 1) % 3]}</h2>
    <p class="sub">${again ? 'Nothing has changed since your last try, so it costs nothing.' : clash ? 'Some pets share a row or column. They are marked red.' : 'At least one pet is in the wrong place.'} ${saved ? 'Your extra life covered this one, so it costs nothing and does not count.' : many(mistakes, 'wrong answer') + ' so far.'}</p>
    <div class="acts"><button class="btn" data-close>Keep looking</button><button class="btn ghost" data-hint>Show me a wrong pet · −${COST} pts</button></div></div>`);
  s.addEventListener('click', (e) => { if (e.target.closest('[data-hint]')) { s.remove(); hint(); } });
}

// ---- give up ----
function askGiveUp() {
  const s = sheet(`<h2>Give up this case?</h2><p class="sub">${G.practice ? 'You will see the answer. This is practice, so you can try again after that.' : 'You will see the answer. You get no points for this case and cannot rank in it today.'}</p>
    <div class="acts"><button class="btn" data-close>Keep playing</button><button class="btn ghost danger" data-yes>Give up</button></div>`);
  s.addEventListener('click', (e) => {
    if (!e.target.closest('[data-yes]') || !G || G.done) return;
    s.remove(); tick();
    if (!G.practice) ls.set(quitKey(G.date, G.lv), { ms: G.ms });
    localStorage.removeItem(gameKey(G.date, G.lv));
    reveal();
  });
}
// Ends the game with the solution on the board. Nothing is saved as a result or sent.
function reveal() {
  clearInterval(timer);
  Object.assign(G, { done: true, gaveUp: true, pos: [...G.p.sol], notes: G.p.sol.map(() => []), x: [], sel: -1, xm: false });
  $('#pb').remove(); paint();
}

// ---------------- result + share ----------------
const STARS = ['', '1 star: 3 or more wrong answers or hints', '2 stars: 1 or 2 wrong answers or hints', '3 stars: no wrong answers and no hints'];
// sending: after a solve, a promise for the badges it unlocked, settled once the result was sent (or could not be).
async function resultSheet(date, lv, d, fromHome, p, sending) {
  const ranked = !d.practice; let closed = false;
  const html = () => `<div class="win"><div id="tf">${pet(S.me.avatar || 0, 'win-cat')}</div><h2>${fromHome ? 'Already solved' : 'Case closed!'}</h2>
      <div class="stars">${[1, 2, 3].map((n) => ico(I.star, `class="${n <= d.stars ? 'on' : ''}" style="animation-delay:${n * 120}ms"`)).join('')}</div><p class="starnote">${STARS[d.stars]}</p>
      <p class="sub">${lvName(lv)} · Case ${d.level} · ${fmtDate(date)}${ranked ? '' : ' · practice'}</p>
      <div class="facts"><div><b>${d.score}</b><span>points</span></div><div><b>${fmtTime(d.ms)}</b><span>solve time</span></div><div><b>${d.mistakes}</b><span>${d.mistakes === 1 ? 'wrong answer' : 'wrong answers'}</span></div></div>
      ${calcHtml(lv, d)}<p class="sub" id="rk">${ranked ? 'Checking your rank…' : ''}</p><div id="fresh"></div>
      <div class="acts"><button class="btn" data-share>${SHARE_ICO}Share result</button>${ranked ? '<button class="btn ghost" data-lb>See leaderboard</button>' : ''}<button class="btn ghost" data-close data-home>Done</button></div></div>`;
  const s = sheet(html(), () => { closed = true; if (G?.done || sending) go(S.tab); });
  s.addEventListener('click', (e) => {
    if (e.target.closest('[data-share]')) shareSheet(shareText(date, lv, d));
    if (e.target.closest('[data-lb]')) { S.rank = { tab: lv, date }; S.tab = 'ranks'; s.remove(); go('ranks'); }
  });
  const showThief = () => (p ? Promise.resolve(p) : boardOf(date, lv)).then((q) => { const t = M.thiefOf(q); $('#tf', s).innerHTML = `${pet(q.pets[t], 'win-cat')}<p class="thief">${M.petName(q, t)} took the treats!</p>`; }).catch(() => {});
  showThief();
  if (!ranked) return;
  if (sending) {
    const fresh = await sending, now = recOf(date, lv);
    if (closed) { S.drawn = ''; return; } // closed early: the page was drawn without this result, so untilMidnight redraws it
    if (now.sortKey !== d.sortKey) { d = now; $('.win', s).outerHTML = html(); showThief(); } // solved on another device first
    $('#fresh', s).innerHTML = unlocked(fresh);
  }
  try {
    const list = await S.be.board(`${date}_${lv}`), i = list.findIndex((u) => u.uid === S.me.uid), el = $('#rk', s);
    if (i >= 0) { el.className = 'rankbox' + (i < 3 ? ' top' : ''); el.innerHTML = `<i>${['🥇', '🥈', '🥉'][i] || '🏅'}</i><span>You are <b>#${i + 1}</b> of ${list.length}${date === S.today ? ' today' : ''}</span>`; } else el.textContent = recOf(date, lv)?.sent ? 'Your result is saved.' : 'Your result is not sent yet.';
  } catch { $('#rk', s).textContent = ''; }
}
// Never names the thief: friends play the same case.
function shareText(date, lv, d) {
  return [`🔍 Petdoku Mystery #${d.level} · ${fmtDate(date)}`, lvName(lv) + (d.practice ? ' · practice' : ''), '', `${'⭐'.repeat(d.stars)}${'☆'.repeat(3 - d.stars)}  ${d.score} pts`,
    `⏱️ ${fmtTime(d.ms)}   ${d.mistakes ? '❌ ' + many(d.mistakes, 'wrong answer') : '✅ First try'}   💡 ${d.hints ? many(d.hints, 'hint') : 'No hints'}`, '', 'Can you catch the treat thief?', location.origin + '/mystery' + (DEMO ? '?demo' : '')].join('\n');
}

// ---------------- how to play ----------------
// A small scene: rows of floor letters (a, b = rooms), things by square, pets by square.
function mini(rows, { obj = {}, pets = {}, x = [], ok = [] } = {}) {
  const n = rows[0].length, cells = rows.join('');
  return `<div class="scene mini" style="--n:${n}">${[...cells].map((r, i) => {
    const c = i % n, y = (i / n) | 0, wall = [c < n - 1 && cells[i + 1] !== r && 'wr', i + n < cells.length && cells[i + n] !== r && 'wb', c === n - 1 && 'er', y === rows.length - 1 && 'eb'].filter(Boolean).join(' ');
    return `<span class="mc plank ${wall} ${ok.includes(i) ? 'target' : ''}" style="--tint:${r === 'a' ? FLOORS[1][0] : FLOORS[3][0]}">${obj[i] ? pieceArt(obj[i]) : ''}${pets[i] != null ? pet(pets[i]) : ''}${x.includes(i) ? '<i class="xx"></i>' : ''}</span>`;
  }).join('')}</div>`;
}
const HOW = [
  { t: 'Someone took the treats', p: 'Every pet was somewhere in the house. Work out where each one was, and you will know who did it.', art: () => mini(['aab', 'aab', 'abb'], { obj: { 2: 'P', 3: 'T' }, pets: { 1: 2, 5: 0, 6: 4 } }) },
  { t: 'One pet per row and column', p: 'No two pets share a row or a column. Pets cannot stand on a table, shelf, plant or box. Rugs, cushions and baskets are fine.', art: () => mini(['aaaa', 'aaaa', 'aaaa', 'aaaa'], { obj: { 0: 'S', 11: 'P', 14: 'R' }, pets: { 5: 0 }, x: [1, 4, 6, 7, 9, 13] }) },
  { t: 'Read the clues', p: '<b>Beside</b> means left, right, above or below, in the same room. A wall in between does not count. <b>North</b> is any row higher up, <b>west</b> any column to the left. A <b>corner</b> is where two walls of a room meet.', art: () => mini(['aab', 'aab', 'aab'], { obj: { 4: 'P' }, ok: [1, 3, 7], x: [5] }) },
  { t: 'Find the thief', p: 'The treats were yours: your own pet is always the owner. Exactly one other pet was in the same room. That pet is the thief.', art: () => mini(['aabb', 'aabb', 'aabb', 'aabb'], { obj: { 2: 'K' }, pets: { 1: 2, 4: 3, 11: 5, 14: 8 }, ok: [4] }) },
  { t: 'Tap to play', p: 'Tap a pet’s clue to select it. Tap a square for a note, <b>double tap</b> to place the pet. To take a placed pet off, tap it and then <b>Remove</b>. Cross marks squares you have ruled out. Nothing is final until you submit.', art: () => mini(['aaa', 'aaa', 'aaa'], { obj: { 8: 'R' }, pets: { 4: 0 }, x: [1, 3, 5, 7] }) },
  { t: 'Submit your answer', p: `Place every pet, then submit. A wrong answer costs ${COST} points and does not say which pet is wrong. After 10 days in a row in a season, the first one in each case is free the next day. A hint also costs ${COST}. Fast solves earn up to 200 extra. <b>Give up</b> shows the answer, without points. The clock runs until you pause it.`, art: () => pet(0) },
  SEASON_SLIDE,
];
const howTo = (onClose) => slides(HOW, 'purr:myst:seenHowTo', onClose);

if (DEMO) window.__game = () => G; // for testing in demo mode only
// The first visit starts with the story, while the page loads behind it. On test hosts ?intro shows it again.
const ready = boot().catch((e) => console.error(e));
if (!ls.get('purr:myst:seenIntro') || (TEST_HOST && new URLSearchParams(location.search).has('intro'))) {
  intro(ready).then(async () => {
    ls.set('purr:myst:seenIntro', 1);
    await ready; await new Promise((r) => setTimeout(r, 900)); // a look at the home screen before How to play opens
    if (S.me && S.tab === 'home' && !inGame() && !$('.scrim')) firstHowTo();
  });
}
