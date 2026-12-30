// The season calendar, and the weeks, months, seasons and years the leaderboards add up. No DOM access, so
// scripts can import this file. Days are "YYYY-MM-DD" keys in the player's local date; `to` is the last day.
import { dateKey, parseKey, addDays } from './puzzle.js';

// Seven seasons of 50 days from 2 January, the same every year. The days left over (from 17 or 18 December to
// 1 January) belong to no season. Colour: the season's --accent in app.css, for its champions banner.
export const THEMES = [
  { id: 'frost', name: 'Frost', colour: '#1F6FB0' }, { id: 'blossom', name: 'Blossom', colour: '#BF3F71' },
  { id: 'mango', name: 'Mango summer', colour: '#B85500' }, { id: 'monsoon', name: 'Monsoon', colour: '#0F7377' },
  { id: 'jungle', name: 'Jungle', colour: '#4A7A1E' }, { id: 'harvest', name: 'Harvest', colour: '#A64B1F' },
  { id: 'lanterns', name: 'Lanterns', colour: '#5B3A9E' },
];
const DAYS = 50, FIRST_YEAR = 2027;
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
// Periods whose champions Home shows on `day`: those that ended one to three days ago. The season comes first.
export const justEnded = (day) => ['season', 'month'].map((k) => periodOf(k, addDays(day, -3))).filter((p) => p && p.to < day && p.to >= addDays(day, -3));
