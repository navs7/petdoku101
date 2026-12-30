// Head-to-head maths for the comparison sheet. No DOM, so scripts can test it.
import { addDays } from './puzzle.js';

export const GAMES = [['level_easy', 'Easy'], ['level_moderate', 'Moderate'], ['level_hard', 'Hard'], ['time', 'Time']];

// Both players' ranked results from `from` on, matched board by board (same day, same game).
// a = your results, b = theirs: [{ date, game, score, sortKey, ms, mistakes, hints }].
export function h2h(a, b, from, today, games = GAMES) {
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
  const days = [...Array(14)].map((_, i) => addDays(today, i - 13));
  const perDay = (l) => days.map((d) => l.filter((e) => e.date === d).reduce((t, e) => t + e.score, 0));
  const side = (l, ms) => {
    const ys = perDay(l), best = Math.max(0, ...ys), real = l.filter((e) => e.ms > 0);
    return { pts: avg(l, (e) => e.score), ms: n ? ms / n : null, fast: real.length ? Math.min(...real.map((e) => e.ms)) : null, clean: avg(l, (e) => (e.mistakes ? 0 : 100)), nohint: avg(l, (e) => (e.hints ? 0 : 100)), hints: avg(l, (e) => e.hints), games: l.length, ys, best, bestAt: best ? days[ys.indexOf(best)] : null };
  };
  let run = { who: 0, len: 0 }; // who has won the latest boards in a row
  for (let i = rounds.length - 1; i >= 0 && rounds[i].r; i--) { if (run.len && rounds[i].r !== run.who) break; run = { who: rounds[i].r, len: run.len + 1 }; }
  return { rounds, n, you: count(1), them: count(-1), tie: count(0), run, days, byGame: games.map(([g, l]) => ({ l, you: count(1, g), them: count(-1, g), tie: count(0, g) })), a: side(A, msA), b: side(B, msB) };
}

// 1 when you are ahead on a stat, 2 when they are, 0 when level or unknown. d > 0: higher is better; d < 0: lower is.
export const dir = (x, y, d) => (x == null || y == null || x === y ? 0 : (x > y) === (d > 0) ? 1 : 2);

// Radar scale for one axis: both values relative to the better one, never below 0.12 so the shape stays visible.
export const rel = (x, y, d) => {
  if (x == null || y == null) return [0.5, 0.5];
  const m = d > 0 ? Math.max(x, y) : Math.min(x, y);
  if (!m) return d > 0 ? [0.5, 0.5] : [x ? 0.12 : 1, y ? 0.12 : 1];
  return [x, y].map((v) => Math.max(0.12, d > 0 ? v / m : m / (v || 1e-9)));
};

// Does this browser's history { date: { game: result } } hold fewer sent ranked results than the server counted?
export const isMissing = (h, solved) => Object.values(h).flatMap(Object.values).filter((r) => r && !r.practice && r.sent).length < (solved || 0);
// Petdoku: adds the server's results to the history. A ranked result already there stays, a practice one gives way.
// `sent` is set on both, or isMissing would ask for them again at every start.
export function addResults(h, list) {
  for (const { date, game, rec } of list) {
    const d = (h[date] ||= {});
    if (!d[game] || d[game].practice) d[game] = rec;
    d[game].sent = true;
  }
  return h;
}
