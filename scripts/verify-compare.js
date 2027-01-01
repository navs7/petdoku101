// Checks the head-to-head maths (public/js/compare.js) with small hand-made players.
import { nextStats, liveStreak } from '../public/js/backend.js';
import { h2h, dir, rel, isMissing, addResults } from '../public/js/compare.js';

let failed = 0;
const eq = (label, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.log(`FAIL  ${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); } else console.log(`ok    ${label}`); };

const TODAY = '2026-12-18';
// Score Attack ranks by sortKey ascending (lower = better); results older than `from` must be ignored.
const e = (date, game, sortKey, o = {}) => ({ date, game, sortKey, score: 500, ms: 60000, mistakes: 0, hints: 0, ...o });
const me = [e('2026-12-18', 'level_easy', 100), e('2026-12-17', 'level_easy', 300), e('2026-12-16', 'time', 50000, { ms: 50000 }), e('2026-12-15', 'level_hard', 500), e('2026-11-01', 'level_easy', 1), e('2026-12-14', 'level', 1)];
const you = [e('2026-12-18', 'level_easy', 200), e('2026-12-17', 'level_easy', 250), e('2026-12-16', 'time', 50000, { ms: 50000 }), e('2026-11-01', 'level_easy', 9), e('2026-12-14', 'level', 9)];
const r = h2h(me, you, '2026-12-01', TODAY);

eq('shared boards only (hard 15 Dec has no pair, old and legacy rows ignored)', r.n, 3);
eq('you win a board with the lower rank key', r.rounds[2].r, 1);
eq('they win when their key is lower', r.rounds[1].r, -1);
eq('equal keys are a tie', r.rounds[0].r, 0);
eq('totals', [r.you, r.them, r.tie], [1, 1, 1]);
eq('per game (Easy 1:1, Time level)', [r.byGame[0].you, r.byGame[0].them, r.byGame[3].tie], [1, 1, 1]);
eq('a tie ends a run of wins', r.run, { who: 1, len: 1 });
const sweep = h2h([e('2026-12-16', 'level_easy', 1), e('2026-12-17', 'level_easy', 1), e('2026-12-18', 'level_easy', 1)], [e('2026-12-16', 'level_easy', 2), e('2026-12-17', 'level_easy', 2), e('2026-12-18', 'level_easy', 2)], '2026-12-01', TODAY);
eq('three wins in a row', sweep.run, { who: 1, len: 3 });
eq('14 days ending today', [r.days.length, r.days[13]], [14, TODAY]);
eq('points per day', r.a.ys[13], 500);
eq('no shared boards: nothing to average', h2h(me, [], '2026-12-01', TODAY).a.ms, null);

const LV = [['easy', 'Easy'], ['hard', 'Hard']], my = h2h([e('2026-12-18', 'easy', 1), e('2026-12-18', 'hard', 9)], [e('2026-12-18', 'easy', 2), e('2026-12-18', 'hard', 3)], '2026-12-01', TODAY, LV);
eq('Mystery levels are counted by their own names', my.byGame, [{ l: 'Easy', you: 1, them: 0, tie: 0 }, { l: 'Hard', you: 0, them: 1, tie: 0 }]);

eq('dir: higher is better', [dir(5, 3, 1), dir(3, 5, 1), dir(4, 4, 1)], [1, 2, 0]);
eq('dir: lower is better', [dir(3, 5, -1), dir(5, 3, -1)], [1, 2]);
eq('dir: unknown value', dir(null, 3, 1), 0);
eq('rel: higher is better, scaled to the better one', rel(50, 100, 1), [0.5, 1]);
eq('rel: lower is better (faster scores higher)', rel(30000, 60000, -1), [1, 0.5]);
eq('rel: never below 0.12', rel(1, 1000, 1)[0], 0.12);
eq('rel: unknown is mid-scale', rel(null, 5, 1), [0.5, 0.5]);

// Petdoku: results played on another device are added to this browser's history
const had = { d1: { time: { score: 1 }, level_easy: { score: 2, practice: true } }, d2: { time: { score: 3 } } };
const list = [['d1', 'time', 10], ['d1', 'level_easy', 20], ['d3', 'time', 30]].map(([date, game, score]) => ({ date, game, rec: { score, practice: false } }));
eq('missing: old records without `sent`', isMissing(had, 1), true);
const now = addResults(had, list);
eq('add: own ranked result stays, practice gives way, new day is added', [now.d1.time.score, now.d1.level_easy.score, now.d3.time.score], [1, 20, 30]);
eq('add: a result the server does not have is not marked as sent', now.d2.time.sent, undefined);
eq('missing: nothing more to fetch afterwards', isMissing(now, 3), false);

// The streak that is stored with a result, and the one that is shown.
const st = (lastDate, date, streak = 7, bestStreak = 9) => { const s = nextStats({ lastDate, streak, bestStreak, totalPoints: 100, solved: 3 }, { date, score: 50 }); return [s.streak, s.bestStreak, s.lastDate, s.totalPoints, s.solved]; };
eq('streak: first result ever', nextStats({}, { date: '2027-01-01', score: 50 }), { streak: 1, bestStreak: 1, lastDate: '2027-01-01', totalPoints: 50, solved: 1 });
eq('streak: the next day, over a new year', st('2026-12-31', '2027-01-01', 9), [10, 10, '2027-01-01', 150, 4]);
eq('streak: a second result the same day', st('2027-01-01', '2027-01-01'), [7, 9, '2027-01-01', 150, 4]);
eq('streak: a missed day starts again', st('2027-01-01', '2027-01-03'), [1, 9, '2027-01-03', 150, 4]);
eq('streak: a late result of an older day changes only the totals', st('2027-01-03', '2027-01-02'), [7, 9, '2027-01-03', 150, 4]);
eq('streak shown: today, yesterday, two days ago, never', ['2027-01-03', '2027-01-02', '2027-01-01', null].map((lastDate) => liveStreak({ streak: 7, lastDate }, '2027-01-03')), [7, 7, 0, 0]);

console.log(failed ? `\n${failed} failed` : '\nall compare checks passed');
process.exit(failed ? 1 : 0);
