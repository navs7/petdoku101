// The season calendar, and the weeks, months, seasons and years the leaderboards add up. No DOM access, so
// scripts can import this file. Days are "YYYY-MM-DD" keys in the player's local date; `to` is the last day.
import { dateKey, parseKey, addDays } from './puzzle.js';

// Seven seasons of 50 days from 2 January, the same every year. The days left over (from 17 or 18 December to
// 1 January) belong to no season. Colour: the season's --accent in app.css, for its champions banner.
export const THEMES = [
  { id: 'frost', name: 'Frost', colour: '#1F6FB0', icon: '❄️', badge: 'Frost friend' }, { id: 'blossom', name: 'Blossom', colour: '#BF3F71', icon: '🌸', badge: 'Blossom buddy' },
  { id: 'mango', name: 'Mango summer', colour: '#B85500', icon: '🥭', badge: 'Mango lover' }, { id: 'monsoon', name: 'Monsoon', colour: '#0F7377', icon: '🌧️', badge: 'Monsoon mate' },
  { id: 'jungle', name: 'Jungle', colour: '#4A7A1E', icon: '🌿', badge: 'Jungle scout' }, { id: 'harvest', name: 'Harvest', colour: '#A64B1F', icon: '🌾', badge: 'Harvest hand' },
  { id: 'lanterns', name: 'Lanterns', colour: '#5B3A9E', icon: '🏮', badge: 'Lantern keeper' },
];
export const DAYS = 50;
const FIRST_YEAR = 2027;
export const PERIODS = { week: 'Weekly', month: 'Monthly', season: 'Season', year: 'Yearly' };

const year = (day) => +day.slice(0, 4);
const range = (from, to) => [from, to].map((k) => parseKey(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })).join(' to ');
function season(y, n) {
  const from = addDays(`${y}-01-02`, n * DAYS), to = addDays(from, DAYS - 1);
  return { kind: 'season', from, to, n: n + 1, theme: THEMES[n], name: `Season ${n + 1}: ${THEMES[n].name}`, dates: `${range(from, to)} ${y}` };
}
// The season running on `day`, or null.
export function seasonOn(day) {
  const y = year(day), n = Math.floor(Math.round((parseKey(day) - parseKey(`${y}-01-02`)) / 864e5) / DAYS);
  return y >= FIRST_YEAR && n >= 0 && n < THEMES.length ? season(y, n) : null;
}
// The period of this kind that holds `day`. Between seasons that is the last one that ended; null before the first.
export function periodOf(kind, day) {
  if (kind === 'season') return seasonOn(day) || (year(day) > FIRST_YEAR || day > `${FIRST_YEAR}-01-01` ? season(day.endsWith('-01-01') ? year(day) - 1 : year(day), THEMES.length - 1) : null);
  const d = parseKey(day), y = d.getFullYear(), m = d.getMonth();
  if (kind === 'week') { const from = addDays(day, -((d.getDay() + 6) % 7)), to = addDays(from, 6); return { kind, from, to, name: range(from, to), dates: 'Monday to Sunday' }; }
  if (kind === 'month') { const from = dateKey(new Date(y, m, 1)), to = dateKey(new Date(y, m + 1, 0)); return { kind, from, to, name: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), dates: range(from, to) }; }
  return { kind, from: `${y}-01-01`, to: `${y}-12-31`, name: String(y), dates: 'January to December' };
}
export const before = (p) => periodOf(p.kind, addDays(p.from, -1));
export function after(p) {
  const next = periodOf(p.kind, addDays(p.to, 1));
  return next.from === p.from ? season(year(p.from) + 1, 0) : next; // the days after the last season still point at it
}
// Periods whose champions Home shows on `day`: those that ended one to three days ago. The longest comes first.
export const justEnded = (day) => ['year', 'season', 'month'].map((k) => periodOf(k, addDays(day, -3))).filter((p) => p && p.to < day && p.to >= addDays(day, -3));

// ---- a player's own season: progress, goals and badges ----
// `rows` are ranked results with their `date` and `game`. Everything is worked out from them, nothing is stored.
const gap = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
// Which day of the season `day` is (1 to 50) and how long is left.
export function seasonDay(p, day) {
  const left = gap(day, p.to);
  return { n: gap(p.from, day) + 1, left: left > 1 ? `${left} days left` : left ? '1 day left' : 'last day' };
}
export const GOALS = { days: 20, clean: 10, hard: 5 }; // days with a solve, solves without a mistake or hint, Hard boards
export function seasonTally(rows, p) {
  const list = rows.filter((r) => r.date >= p.from && r.date <= p.to), days = {};
  for (const r of list) days[r.date] = (days[r.date] || 0) + (r.score || 0);
  const t = { days: Object.keys(days).length, clean: list.filter((r) => !r.mistakes && !r.hints).length, hard: list.filter((r) => r.game === 'hard').length };
  return { ...t, played: days, solved: list.length, points: list.reduce((s, r) => s + (r.score || 0), 0),
    best: Object.entries(days).sort((a, b) => b[1] - a[1])[0], // [date, points]
    fastest: list.length ? Math.min(...list.map((r) => r.ms)) : 0,
    goals: Object.keys(GOALS).filter((k) => t[k] >= GOALS[k]).length };
}
// The reward for every STREAK days in a row of one season: an extra life on the next day, if that is in the same season.
// Null, or { when: 'today' (usable on `day`) or 'tomorrow' (`day` completed the streak), n: the days in a row }.
const STREAK = 10;
// The days in a row up to yesterday and up to `day`, within season `p`.
function runs(rows, p, day) {
  const played = new Set(rows.map((r) => r.date));
  const run = (d) => { let n = 0; while (d >= p.from && played.has(d)) { n++; d = addDays(d, -1); } return n; };
  return [run(addDays(day, -1)), run(day)];
}
export function extraLife(rows, day) {
  const p = seasonOn(day); if (!p) return null;
  const [past, now] = runs(rows, p, day);
  if (past && past % STREAK === 0) return { when: 'today', n: past };
  return now && now % STREAK === 0 && day < p.to ? { when: 'tomorrow', n: now } : null;
}
// How far the player is towards the next extra life: { n: 0 to STREAK, of: STREAK, when: as in extraLife, if there is one }.
// Null outside a season and when too few days are left to earn one. Until today's solve it counts up to yesterday.
export function lifeProgress(rows, day) {
  const p = seasonOn(day); if (!p) return null;
  const x = extraLife(rows, day); if (x) return { n: STREAK, of: STREAK, when: x.when };
  const [past, now] = runs(rows, p, day), n = (now || past) % STREAK;
  return addDays(day, STREAK - n - (now ? 0 : 1)) < p.to ? { n, of: STREAK } : null; // the 10th day must have a next day in the season
}
// The season whose recap is offered on `day`: it ended in the last seven days, or no new one has started yet.
export function recapSeason(day) {
  const p = periodOf('season', addDays(day, -7));
  return p && p.to < day && (!seasonOn(day) || p.to >= addDays(day, -7)) ? p : null;
}
// Season badges as [emoji, name, how to earn, progress, goal, true]. Days count within one season of one year.
// `one`: what the game calls a board. Keep the number a multiple of four.
export function seasonBadges(rows, one) {
  const seasons = [];
  for (const { date } of rows) { // seasonOn also writes out dates, too slow to call for every day of a long history
    if (seasons.some((p) => date >= p.from && date <= p.to)) continue;
    const p = seasonOn(date); if (p) seasons.push(p);
  }
  const all = seasons.map((p) => ({ p, ...seasonTally(rows, p) }));
  const most = (key, list = all) => Math.max(0, ...list.map((t) => t[key]));
  const each = THEMES.map((th) => [th.icon, th.badge, `Solve a ${one} on ${GOALS.days} days of one ${th.name} season`, most('days', all.filter((t) => t.p.theme === th)), GOALS.days, true]);
  return [...each,
    ['🎬', 'Opening day', `Solve a ${one} on the first day of a season`, all.some((t) => t.played[t.p.from] != null) ? 1 : 0, 1, true],
    ['🏅', 'Season regular', `Solve a ${one} on 40 days of one season`, most('days'), 40, true],
    ['💯', 'Every single day', `Solve a ${one} on all ${DAYS} days of one season`, most('days'), DAYS, true],
    ['🎯', 'Goal getter', 'Finish all three goals in one season', most('goals'), 3, true],
    ['🌍', 'All year round', 'Earn all seven season badges', each.filter((b) => b[3] >= b[4]).length, THEMES.length, true],
  ];
}
