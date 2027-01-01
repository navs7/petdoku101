// Screens both games share: the head-to-head sheet, the Me page, levels, badges and the Google link.
// Each game passes in its own badges, ranks, wording and results.
import { dateKey, parseKey, addDays, fmtTime } from './puzzle.js';
import { ANIMALS, pet } from './pets.js';
import { ls, liveStreak } from './backend.js';
import { $, $$, esc, ico, I, fmtDate, toast, sheet, shareSheet, runner, NO_PLAYER, IN_APP } from './ui.js';
import { DAYS, GOALS, THEMES, periodOf, seasonOn, seasonDay, seasonTally, recapSeason, extraLife, lifeProgress } from './periods.js';
import { GAMES, h2h, dir, rel } from './compare.js';

// Link this player to Google. `done` runs after a plain link; a Google account that already has a player switches to
// it, and `switched` gets that player.
export async function linkGoogle(be, done, switched) {
  try { await be.link(); toast('Progress saved to your Google account'); done(); }
  catch (err) {
    if (err.inapp) return toast(IN_APP, 6000);
    if (!err.exists) return toast('Sign-in did not finish');
    if (!confirm('That Google account already has a Petdoku player. Switch to it? Progress on this browser will not carry over.')) return;
    try { const p = await be.signIn(); if (p) await switched(p); else toast(NO_PLAYER, 6000); } catch { toast('Sign-in did not finish'); }
  }
}

// Levels run on total points: level L starts at 400 x (L-1)^2 points.
export const levelOf = (xp) => Math.floor(Math.sqrt((xp || 0) / 400)) + 1;
const sinceText = (u) => (u.createdAt ? `Playing since ${fmtDate(dateKey(new Date(u.createdAt)), { day: 'numeric', month: 'long', year: 'numeric' })}. ` : '');
// Badges this solve unlocked, for the result sheet. Badge rows: [emoji, name, how to earn, progress, goal].
export const unlocked = (fresh) => (fresh.length ? `<div class="unlock"><b>${fresh.length === 1 ? 'New badge unlocked!' : fresh.length + ' new badges unlocked!'}</b>${fresh.map(([e, n, r], k) => `<div style="animation-delay:${k * 150}ms"><i>${e}</i><span><b>${n}</b>${r}</span></div>`).join('')}</div>` : '');

// The slide about seasons, for both how-tos.
export const SEASON_SLIDE = { t: 'Seven seasons a year', p: 'A season lasts 50 days. The first starts on 2 January. Each brings a new look, its own leaderboard and champions, three goals and a badge for playing 20 days. Season points start from zero every time; your total points, level and streak carry on. Your season is on the <b>Me</b> tab.',
  art: () => `<div class="seas">${THEMES.map((t) => `<span><i>${t.icon}</i>${t.name}</span>`).join('')}</div>` };

// Home: the strip about the extra life for a 10-day streak, on the day it is earned and the day it can be used.
// On the first three days of a season it tells everyone about the reward. words: the game's KIT.life.
export function lifeBanner(rows, today, words) {
  const x = extraLife(rows, today), p = seasonOn(today);
  if (!x && !(p && seasonDay(p, today).n <= 3)) return '';
  return `<section class="lifeb" aria-label="Extra life"><i aria-hidden="true">♥</i><p><b>${!x ? words.title : x.when === 'today' ? 'Extra life today' : `${x.n} days in a row this season!`}</b>${words[x ? x.when : 'start']}</p></section>`;
}
// The season card's row about the next extra life.
function lifeRow(rows, today, name) {
  const x = lifeProgress(rows, today); if (!x) return '';
  return `<div class="lifep"><i aria-hidden="true">♥</i><p><b>${name}${x.when ? ' ' + x.when : ''}</b>${x.when ? '' : `<span>${x.n} of ${x.of} days in a row</span>`}</p>
      <div aria-hidden="true">${[...Array(x.of)].map((_, i) => `<s class="${i < x.n ? 'on' : ''}"></s>`).join('')}</div></div>`;
}

const box = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
const goalRows = (t, goals) => `<div class="goals">${Object.keys(GOALS).map((k) => { const n = Math.min(t[k], GOALS[k]), done = n === GOALS[k]; return `<div class="${done ? 'on' : ''}"><span>${goals[k]}</span><em>${done ? '✓ Done' : n + ' of ' + GOALS[k]}</em><i style="--p:${n / GOALS[k]}"></i></div>`; }).join('')}</div>`;
const day = (k) => fmtDate(k, { day: 'numeric', month: 'short' });
const bestDay = (t) => (t.best ? `${t.best[1].toLocaleString()} pts, ${day(t.best[0])}` : '–');
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

// A finished season of this player, as a sheet with a message to share. Returns what opens it, or null without a result.
// kit: the game's wording, see mePage.
export function seasonRecap(rows, p, kit) {
  const t = seasonTally(rows, p); if (!t.solved) return null;
  const title = `${p.theme.name} ${p.from.slice(0, 4)}`;
  return () => {
    const s = sheet(`<div class="recap"><i>${p.theme.icon}</i><h2>Your ${title}</h2><p class="sub">Season ${p.n}, ${p.dates}</p>
      <div class="stats">${box(`${t.days}<small> of ${DAYS}</small>`, 'Days played')}${box(t.points.toLocaleString(), 'Points')}${box(t.best[1].toLocaleString(), `Best day, ${day(t.best[0])}`)}${box(fmtTime(t.fastest), 'Fastest solve')}</div>
      ${goalRows(t, kit.goals)}
      <div class="acts"><button class="btn" data-share>Share my season</button><button class="btn ghost" data-close>Close</button></div></div>`);
    s.addEventListener('click', (e) => {
      if (e.target.closest('[data-share]')) shareSheet([`${p.theme.icon} My ${title} season in ${kit.brand}`, '', `📅 ${t.days} of ${DAYS} days played`, `⭐ ${t.points.toLocaleString()} points`, `⏱️ Fastest solve ${fmtTime(t.fastest)}`, `🎯 ${t.goals} of 3 goals`, '', kit.url].join('\n'));
    });
  };
}
// The season on the Me page: the running one, or between seasons the one that just ended.
function seasonCard(rows, today, kit) {
  const p = periodOf('season', today);
  if (!p) return `<section class="seacard"><h2>${THEMES[0].icon} Season 1: ${THEMES[0].name}</h2><p class="sub">Starts on 2 January 2027 and lasts ${DAYS} days, with its own points, goals and badge. ${kit.life.start}</p></section>`;
  const t = seasonTally(rows, p), on = today <= p.to, { n, left } = seasonDay(p, today), old = recapSeason(today);
  const stamps = [...Array(DAYS)].map((_, i) => { const k = addDays(p.from, i); return `<i class="${t.played[k] != null ? 'on' : ''} ${k === today ? 'td' : ''}"></i>`; }).join('');
  return `<section class="seacard"><h2>${p.theme.icon} ${p.name}</h2><p class="sub">${on ? `Day ${n} of ${DAYS}, ${left}` : `Ended on ${day(p.to)}`}</p>
    <div class="snum"><span><b>${t.points.toLocaleString()}</b> season points</span><span><b>${t.days}</b> ${t.days === 1 ? 'day' : 'days'} played</span></div>
    <div class="stamps" role="img" aria-label="Played on ${days(t.days)} of ${DAYS}">${stamps}</div>
    ${goalRows(t, kit.goals)}${lifeRow(rows, today, kit.life.name)}
    ${old && seasonRecap(rows, old, kit) ? `<button type="button" class="btn ghost" data-recap>${old.theme.icon} See your ${old.theme.name} recap</button>` : ''}</section>`;
}

// The Me page. rows: ranked results with their date and game; played(date): was a game finished that day; mark: its sign
// in the week strip; kit: the game's wording { brand, url, games: [[key, label]], clean, wrong, goals: { days, clean, hard }, guide }.
export function mePage(S, { badges, seenKey, ranks, rows, played, mark, kit, petNote = '', go, howTo, switched }) {
  const u = S.me, xp = u.totalPoints || 0, lv = levelOf(xp), from = 400 * (lv - 1) ** 2, span = 400 * (2 * lv - 1);
  const pct = Math.round(((xp - from) / span) * 100);
  const week = [...Array(7)].map((_, i) => addDays(S.today, i - 6));
  const seen = ls.get(seenKey, []), earned = (b) => b[3] >= b[4], isNew = (b) => earned(b) && !seen.includes(b[1]), got = badges.filter(earned);
  const badge = (b) => { const [e, n, d, p, g] = b; return `<button class="bdg ${earned(b) ? 'on' : ''} ${isNew(b) ? 'new' : ''}" data-bdg="${esc(n + ': ' + (earned(b) ? d + ' (earned)' : d + ' · ' + Math.min(p, g) + ' of ' + g))}"><i>${e}</i><span>${n}</span></button>`; };
  // One row on the page: new badges, then other earned ones (season badges first), then those closest to being earned.
  const order = (b) => (earned(b) ? (isNew(b) ? 4 : 2) + (b[5] ? 1 : 0) : b[3] / b[4]), row = [...badges].sort((a, b) => order(b) - order(a)).slice(0, 4);
  const see = (list) => ls.set(seenKey, badges.filter((b) => earned(b) && (seen.includes(b[1]) || list.includes(b))).map((b) => b[1]));
  see(row); // the others keep their dot until More shows them
  const cleanOf = (l) => l.filter((r) => !r.mistakes && !r.hints).length, sum = (l, k) => l.reduce((t, r) => t + (r[k] || 0), 0);
  const avg = (l) => (l.length ? fmtTime(sum(l, 'ms') / l.length) : '–');
  const main = box((u.solved || 0).toLocaleString(), 'Solved') + box(xp.toLocaleString(), 'Points') + box(cleanOf(rows), kit.clean) + box(avg(rows), 'Average');
  const head = (title, what) => `<div class="mhead"><b>${title}</b><button type="button" class="moreb" data-all="${what}" aria-label="More ${what}">More ${ico(I.fwd)}</button></div>`;
  const group = (title, list) => `<h3>${title} · ${list.filter(earned).length} of ${list.length}</h3><div class="bdgs">${list.map(badge).join('')}</div>`;
  const note = 'Only ranked games count, not practice.';
  const allBadges = () => `<h2>Badges</h2><p class="sub">${got.length} of ${badges.length} earned. Tap a badge to see how to earn it. ${note}</p>${group('Seasons', badges.filter((b) => b[5]))}${group('All-time', badges.filter((b) => !b[5]))}`;
  const allStats = () => {
    const ever = seasonTally(rows, { from: '', to: '9' }), p = seasonOn(S.today), // every date lies between these two
      t = p && seasonTally(rows, p);
    const list = (items) => `<dl class="slist">${items.map(([l, v]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
    return `<h2>Your stats</h2><p class="sub">${note} Spotless means no mistakes and no hints.</p><div class="stats four">${main}</div>
      ${list([['Days played', ever.days], ['Best streak', days(u.bestStreak || 0)], ['Best day', bestDay(ever)], ['Stars earned', sum(rows, 'stars').toLocaleString()], ['Hints used', sum(rows, 'hints')], [kit.wrong, sum(rows, 'mistakes')]])}
      <h3>By game</h3><div class="stbl"><table><thead><tr><th></th><th>Solved</th><th>Best time</th><th>Average</th><th>Top score</th><th>${kit.clean}</th></tr></thead><tbody>${kit.games.map(([k, l]) => { const g = rows.filter((r) => r.game === k); return `<tr><th>${l}</th><td>${g.length}</td>${g.length ? `<td>${fmtTime(Math.min(...g.map((r) => r.ms)))}</td><td>${avg(g)}</td><td>${Math.max(...g.map((r) => r.score || 0))}</td><td>${Math.round((cleanOf(g) / g.length) * 100)}%</td>` : '<td>–</td>'.repeat(4)}</tr>`; }).join('')}</tbody></table></div>
      ${t ? `<h3>${p.name}</h3>${list([['Points', t.points.toLocaleString()], ['Days played', `${t.days} of ${DAYS}`], ['Solved', t.solved], ['Best day', bestDay(t)], ['Fastest solve', t.solved ? fmtTime(t.fastest) : '–'], ['Goals', `${t.goals} of 3`]])}` : ''}`;
  };
  const tapBadge = (e) => { const b = e.target.closest('[data-bdg]'); if (b) toast(b.dataset.bdg, 3500); return !!b; };
  return {
    html: `<div class="hero"><div class="ring" style="--p:${pct}"><div class="in">${pet(u.avatar || 0)}</div><em>Lv ${lv}</em></div>
        <div><h1>@${esc(u.username)}</h1><p class="rank">Level ${lv} · ${ranks[Math.min(lv - 1, ranks.length - 1)]}</p><p class="sub">${xp.toLocaleString()} / ${(400 * lv * lv).toLocaleString()} points to level ${lv + 1}</p></div></div>
      <div class="flame"><div class="fl"><i>🔥</i><div><b>${liveStreak(u)}</b><span>day streak</span></div><div class="bs"><b>${u.bestStreak || 0}</b><span>best</span></div></div>
        <div class="wk">${week.map((k) => { const n = played(k); return `<div class="${n ? 'on' : ''} ${k === S.today ? 'td' : ''}"><i>${n ? mark : ''}</i><span>${parseKey(k).toLocaleDateString(undefined, { weekday: 'narrow' })}</span></div>`; }).join('')}</div></div>
      ${seasonCard(rows, S.today, kit)}
      <div class="opt msec">${head(`Badges · ${got.length} of ${badges.length}`, 'badges')}<div class="bdgs">${row.map(badge).join('')}</div></div>
      <div class="opt msec">${head('Your stats', 'stats')}<div class="stats four">${main}</div></div>
      <button type="button" class="guide" data-how><span><b>How to play</b>${kit.guide}<em>Open the guide</em></span>${pet(u.avatar || 0)}</button>
      <div class="set">
        <div class="opt"><b>Your pet</b><div class="avatars" id="av">${ANIMALS.map((c, i) => `<button class="avatar" aria-label="${c.n}" aria-pressed="${i === (u.avatar || 0)}" data-i="${i}">${pet(i)}</button>`).join('')}</div>${petNote}</div>
        ${S.be.link ? (S.be.linked() ? `<div class="opt"><b>Progress saved</b><p class="sub">Linked to ${esc(S.be.linked())}. Sign in with it to get your results back on any device.</p></div>`
          : '<div class="opt"><b>Keep your progress</b><p class="sub">Right now it lives in this browser and is lost if site data is cleared. Sign in with Google to keep it.</p><button class="btn" data-link>Sign in with Google</button></div>') : ''}
        <p class="sub note">${sinceText(u)}</p>
        ${S.be.mode === 'local' ? '<button class="link" data-reset>Reset demo data</button>' : ''}
      </div>`,
    bind(el) {
      el.addEventListener('click', async (e) => {
        const a = e.target.closest("[data-i]");
        if (tapBadge(e)) return;
        const all = e.target.closest('[data-all]');
        if (all) { if (all.dataset.all === 'badges') { see(badges); sheet(allBadges()).addEventListener('click', tapBadge); } else sheet(allStats()); return; }
        if (e.target.closest('[data-recap]')) return seasonRecap(rows, recapSeason(S.today), kit)();
        if (e.target.closest('[data-how]')) return howTo();
        if (e.target.closest('[data-link]')) return linkGoogle(S.be, () => go('me'), switched);
        if (a) { try { S.me = await S.be.setAvatar(+a.dataset.i); go('me'); } catch { toast('Could not save'); } }
        if (e.target.closest('[data-reset]') && confirm('Erase all demo data on this device?')) { localStorage.clear(); location.reload(); }
      });
    },
  };
}

// ---------------- compare ----------------
const H2H_DAYS = 30;
// Both players' ranked results from the last H2H_DAYS days, matched board by board.
// A player's results from `from` on, kept for 5 minutes so opening a comparison again (or the same player twice) costs no reads.
const entryCache = new Map();
export const forgetEntries = () => entryCache.clear(); // after a new result, or Compare would miss it
async function entriesSince(be, uid, from) {
  const c = entryCache.get(uid);
  if (c && c.from <= from && Date.now() - c.at < 300000) return c.list;
  const list = await be.entriesOf(uid, from);
  entryCache.set(uid, { from, at: Date.now(), list });
  return list;
}
// f: the other player. games: [[key, label]]; clean: the label for games without a mistake.
export async function compare(S, f, { games = GAMES, clean = 'Games without a wrong pet' } = {}) {
  if ($('#cmp')) return; // a comparison is already open (a quick double tap)
  const s = sheet(`<h2>Head to head</h2><div id="cmp">${runner('Comparing…')}</div>`);
  const box = $('#cmp', s);
  let mine, theirs;
  try {
    let prof;
    const from = addDays(S.today, 1 - H2H_DAYS);
    [mine, theirs, prof] = await Promise.all([entriesSince(S.be, S.me.uid, from), entriesSince(S.be, f.uid, from), S.be.profile(f.uid)]);
    f = { ...f, ...(prof || {}) }; // current streak, level and points of that player
  }
  catch (e) { console.error(e); box.innerHTML = '<div class="empty">Could not load the comparison.</div>'; return; }
  if (!s.isConnected) return;
  const r = h2h(mine, theirs, addDays(S.today, 1 - H2H_DAYS), S.today, games), me = S.me, N = esc(f.username);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ---- scoreboard rows
  const stats = [
    ['Points per game', r.a.pts, r.b.pts, 1, (v) => Math.round(v).toLocaleString()],
    ['Solve time, same boards', r.a.ms, r.b.ms, -1, fmtTime],
    ['Fastest solve', r.a.fast, r.b.fast, -1, fmtTime],
    [clean, r.a.clean, r.b.clean, 1, (v) => Math.round(v) + '%'],
    ['Hints per game', r.a.hints, r.b.hints, -1, (v) => v.toFixed(1)],
    ['Games played', r.a.games, r.b.games, 1, String],
    ['Day streak', liveStreak(me), f.streak, 1, String],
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
  const form = last.length ? `<div class="form" role="img" aria-label="Last ${last.length} shared boards, oldest first">${last.map((x, i) => `<i class="fc ${x.r === 1 ? 'a' : x.r === -1 ? 'b' : 't'}" style="--i:${i}" title="${dShort(x.date)}, ${games.find((g) => g[0] === x.game)[1]}: ${x.r === 1 ? 'you won' : x.r === -1 ? '@' + f.username + ' won' : 'level'}"></i>`).join('')}</div>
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
    <p class="sub note">Last ${H2H_DAYS} days, ranked games only. Solve time compares boards you both played.</p>`;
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
}
