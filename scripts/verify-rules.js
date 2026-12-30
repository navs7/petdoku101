// Checks firestore.rules against the Firestore emulator (no dependencies; talks to its REST API).
// Run:  npm run test:rules     (needs Java for the emulator)
// Each case states whether the write must be ALLOWED or DENIED; any mismatch fails the run.
import { scoreMystery } from '../public/js/mystery-rules.js';

const PROJECT = 'petdoku-101';
const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const ROOT = `projects/${PROJECT}/databases/(default)/documents`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
// The emulator accepts unsigned tokens, so any uid can be simulated.
const token = (uid) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: uid, user_id: uid, iat: 1, exp: 9999999999, firebase: { sign_in_provider: 'anonymous', identities: {} } })}.`;

const val = (v) => (v === null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === 'number' ? { doubleValue: v } : { stringValue: String(v) });
const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));
const create = (path, data) => ({ update: { name: `${ROOT}/${path}`, fields: fields(data) }, currentDocument: { exists: false } });
const update = (path, data) => ({ update: { name: `${ROOT}/${path}`, fields: fields(data) }, updateMask: { fieldPaths: Object.keys(data) }, currentDocument: { exists: true } });
async function commit(uid, writes) {
  const r = await fetch(`http://${HOST}/v1/${ROOT}:commit`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${uid === 'ADMIN' ? 'owner' : token(uid)}` }, body: JSON.stringify({ writes }) });
  return { ok: r.ok, body: r.ok ? '' : await r.text() };
}

const pad = (n) => String(n).padStart(2, '0');
const day = (offset = 0) => { const d = new Date(Date.now() + offset * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const TODAY = day();
const profile = (uid, username) => ({ uid, username, avatar: 2, streak: 0, bestStreak: 0, totalPoints: 0, solved: 0, lastDate: null, createdAt: Date.now() });
const signUp = (uid, username) => [create(`usernames/${username}`, { uid, createdAt: Date.now() }), create(`users/${uid}`, profile(uid, username))];
// A result exactly as the app builds it.
function entry(uid, username, game, o = {}) {
  const ms = o.ms ?? 61000, mistakes = o.mistakes ?? 0, hints = o.hints ?? 0, isTime = game === 'time';
  const base = { level_easy: 300, level_moderate: 550, level_hard: 800 }[game] || 0;
  const adj = ms + mistakes * 15000 + hints * 30000;
  const score = isTime ? Math.round(Math.min(1000, Math.max(100, 1000 - (adj / 1000) * 3))) : Math.max(50, base - mistakes * 50 - hints * 75 + Math.max(0, Math.round(200 - ms / 1000 / 1.5)));
  const e = { uid, username, mode: isTime ? 'time' : 'level', date: o.date ?? TODAY, level: 100, score, sortKey: isTime ? adj : (2000 - score) * 1e6 + Math.min(ms, 999999), adj, ms, mistakes, hints, stars: 3, avatar: 2, at: Date.now() };
  if (!isTime) e.diff = game.slice(6);
  return { ...e, ...(o.set || {}) };
}
const result = (uid, username, game, stats, o) => {
  const e = entry(uid, username, game, o), id = `${o?.date ?? TODAY}_${game}`;
  return [create(`days/${id}/entries/${uid}`, e), update(`users/${uid}`, { streak: 1, bestStreak: 1, lastDate: o?.date ?? TODAY, lastGame: id, totalPoints: (stats.totalPoints || 0) + e.score, solved: (stats.solved || 0) + 1, ...(o?.stats || {}) })];
};

let failed = 0, n = 0;
async function expect(allowed, label, uid, writes) {
  const r = await commit(uid, writes); n++;
  if (r.ok !== allowed) { failed++; console.log(`FAIL  ${label}: expected ${allowed ? 'ALLOWED' : 'DENIED'}${r.body ? ' — ' + r.body.replace(/\s+/g, ' ').slice(0, 160) : ''}`); }
  else console.log(`ok    ${allowed ? 'allowed' : 'denied '}  ${label}`);
}
const A = true, D = false;

// ---- sign-up ----
await expect(A, 'sign up: username + profile in one batch', 'u1', signUp('u1', 'alice'));
await expect(D, 'second username for the same account', 'u1', [create('usernames/alice2', { uid: 'u1', createdAt: 1 })]);
await expect(D, 'username without a profile', 'u2', [create('usernames/squat', { uid: 'u2', createdAt: 1 })]);
await expect(D, 'username already taken', 'u2', signUp('u2', 'alice'));
await expect(D, 'username too long', 'u2', signUp('u2', 'a_name_that_is_far_too_long'));
await expect(D, 'username with markup', 'u2', signUp('u2', '<b>x</b>'));
await expect(D, 'profile for another uid', 'u2', signUp('u3', 'mallory'));
await expect(D, 'profile starting with points', 'u2', [create('usernames/bob', { uid: 'u2', createdAt: 1 }), create('users/u2', { ...profile('u2', 'bob'), totalPoints: 9999 })]);
await expect(D, 'profile with a text avatar', 'u2', [create('usernames/bob', { uid: 'u2', createdAt: 1 }), create('users/u2', { ...profile('u2', 'bob'), avatar: '"><img src=x onerror=alert(1)>' })]);
await expect(D, 'profile with an extra field', 'u2', [create('usernames/bob', { uid: 'u2', createdAt: 1 }), create('users/u2', { ...profile('u2', 'bob'), bio: 'x' })]);
await expect(A, 'second player signs up', 'u2', signUp('u2', 'bob'));

// ---- profile updates ----
await expect(A, 'change avatar', 'u1', [update('users/u1', { avatar: 5 })]);
await expect(D, 'avatar out of range', 'u1', [update('users/u1', { avatar: 42 })]);
await expect(D, 'avatar as text', 'u1', [update('users/u1', { avatar: '<svg onload=alert(1)>' })]);
await expect(D, 'edit own total points', 'u1', [update('users/u1', { totalPoints: 999999 })]);
await expect(D, 'edit own streak', 'u1', [update('users/u1', { streak: 500, bestStreak: 500 })]);
await expect(D, 'rename', 'u1', [update('users/u1', { username: 'root' })]);
await expect(D, "edit another player's avatar", 'u2', [update('users/u1', { avatar: 1 })]);

// ---- results ----
await expect(A, 'Easy result with its stats', 'u1', result('u1', 'alice', 'level_easy', {}));
const easy = entry('u1', 'alice', 'level_easy').score;
await expect(D, 'same result again', 'u1', result('u1', 'alice', 'level_easy', { totalPoints: easy, solved: 1 }));
await expect(D, 'stats again without a new result', 'u1', [update('users/u1', { streak: 1, bestStreak: 1, lastDate: TODAY, lastGame: `${TODAY}_level_easy`, totalPoints: easy * 2, solved: 2 })]);
await expect(D, 'stats with more points than the result', 'u1', result('u1', 'alice', 'level_moderate', { totalPoints: easy, solved: 1 }, { stats: { totalPoints: 50000 } }));
await expect(D, 'streak jumping ahead', 'u1', result('u1', 'alice', 'level_moderate', { totalPoints: easy, solved: 1 }, { stats: { streak: 30, bestStreak: 30 } }));
await expect(A, 'Moderate result with a wrong pet and a hint', 'u1', result('u1', 'alice', 'level_moderate', { totalPoints: easy, solved: 1 }, { mistakes: 1, hints: 1, ms: 240000 }));
await expect(A, 'Hard result, slow solve (no speed bonus)', 'u2', result('u2', 'bob', 'level_hard', {}, { ms: 900000 }));
await expect(A, 'Time Attack result', 'u2', result('u2', 'bob', 'time', { totalPoints: entry('u2', 'bob', 'level_hard', { ms: 900000 }).score, solved: 1 }, { mistakes: 2, hints: 3, ms: 185000 }));
// the app sends fractional milliseconds in adj and sortKey
await expect(A, 'Time Attack result with fractional times', 'u1', [create(`days/${TODAY}_time/entries/u1`, entry('u1', 'alice', 'time', { ms: 90000, set: { adj: 89999.6234, sortKey: 89999.6234 } }))]);
await expect(A, 'Hard result with a fractional rank key', 'u1', [create(`days/${TODAY}_level_hard/entries/u1`, entry('u1', 'alice', 'level_hard', { ms: 400000, set: { adj: 399999.51, sortKey: (2000 - 800) * 1e6 + 399999.51 } }))]);
await expect(A, 'result for yesterday (time zones)', 'u2', [create(`days/${day(-1)}_level_easy/entries/u2`, entry('u2', 'bob', 'level_easy', { date: day(-1) }))]);
await expect(D, 'result for last month', 'u2', [create(`days/${day(-30)}_level_easy/entries/u2`, entry('u2', 'bob', 'level_easy', { date: day(-30) }))]);
await expect(D, 'result for next week', 'u2', [create(`days/${day(7)}_level_easy/entries/u2`, entry('u2', 'bob', 'level_easy', { date: day(7) }))]);
await expect(D, 'old plain _level leaderboard', 'u2', [create(`days/${TODAY}_level/entries/u2`, entry('u2', 'bob', 'level_easy'))]);
await expect(D, 'unknown game id', 'u2', [create(`days/${TODAY}_level_insane/entries/u2`, entry('u2', 'bob', 'level_easy'))]);
await expect(D, 'result in another player\'s name', 'u2', [create(`days/${TODAY}_level_moderate/entries/u1x`, entry('u1x', 'alice', 'level_moderate'))]);
await expect(D, 'result with someone else\'s username', 'u2', [create(`days/${TODAY}_level_moderate/entries/u2`, entry('u2', 'alice', 'level_moderate'))]);
const bad = (label, set, game = 'level_moderate') => expect(D, label, 'u2', [create(`days/${TODAY}_${game}/entries/u2`, entry('u2', 'bob', game, { set }))]);
await bad('score above what Moderate can give', { score: 1000, sortKey: 1000 * 1e6 });
await bad('score higher than the solve allows', { score: entry('u2', 'bob', 'level_moderate').score + 40, sortKey: (2000 - entry('u2', 'bob', 'level_moderate').score - 40) * 1e6 });
await bad('rank key that does not match the score', { sortKey: 1 });
await bad('negative solve time', { ms: -5, adj: -5 });
await bad('four wrong pets on a win', { mistakes: 4 });
await bad('score as text', { score: '<img src=x onerror=alert(1)>' });
await bad('hints as text', { hints: '<script>alert(1)</script>' });
await bad('avatar as text', { avatar: '"><img src=x onerror=alert(1)>' });
await bad('extra field', { note: 'x'.repeat(1000) });
await bad('wrong level name for the board', { diff: 'hard' });
await bad('Time Attack rank key below the real time', { sortKey: 1 }, 'level_hard');
await expect(D, 'Time Attack: adjusted time without penalties', 'u1', [create(`days/${TODAY}_time/entries/u1`, entry('u1', 'alice', 'time', { mistakes: 2, hints: 2, set: { adj: 1000, sortKey: 1000, score: 997 } }))]);
await expect(D, 'not signed in', 'ANON', [create(`days/${TODAY}_time/entries/ANON`, entry('ANON', 'alice', 'time'))]);
await expect(A, 'win with three wrong pets (extra-life day)', 'u2', [create(`days/${TODAY}_level_moderate/entries/u2`, entry('u2', 'bob', 'level_moderate', { mistakes: 3 }))]);
const wrongPets = (mistakes) => [create(`days/${day(-1)}_time/entries/u1`, entry('u1', 'alice', 'time', { mistakes, date: day(-1) }))];
await expect(D, 'Time Attack win with four wrong pets', 'u1', wrongPets(4));
await expect(A, 'Time Attack win with three wrong pets', 'u1', wrongPets(3));

// ---- a result sent late, after a newer day was recorded ----
await expect(A, 'third player signs up', 'u3', signUp('u3', 'carol'));
await expect(A, 'today first', 'u3', result('u3', 'carol', 'level_easy', {}));
const late = { totalPoints: entry('u3', 'carol', 'level_easy').score, solved: 1 };
await expect(D, 'late result also lengthening the streak', 'u3', result('u3', 'carol', 'level_moderate', late, { date: day(-1), stats: { lastDate: TODAY, streak: 2, bestStreak: 2 } }));
await expect(D, 'late result claiming a later date', 'u3', result('u3', 'carol', 'level_moderate', late, { date: day(-1), stats: { lastDate: day(1) } }));
await expect(A, 'late result keeping date and streak', 'u3', result('u3', 'carol', 'level_moderate', late, { date: day(-1), stats: { lastDate: TODAY } }));

// ---- Petdoku Mystery: its own results and stats ----
const solve = (uid, username, level, o = {}) => {
  const ms = o.ms ?? 200000, mistakes = o.mistakes ?? 0, hints = o.hints ?? 0;
  const r = scoreMystery(level, { ms, mistakes, hints }); // the app's own formula
  return { uid, username, date: o.date ?? TODAY, level: 100, diff: level, ...r, ms, mistakes, hints, avatar: 2, at: Date.now(), ...(o.set || {}) };
};
const solveRef = (uid, level, date = TODAY) => `mysteryDays/${date}_${level}/solves/${uid}`;
const mstats = (level, points, o = {}) => ({ streak: 1, bestStreak: 1, lastDate: TODAY, lastGame: `${TODAY}_${level}`, totalPoints: points, solved: 1, ...o });
const m1 = solve('u1', 'alice', 'easy'), m2 = solve('u1', 'alice', 'hard', { mistakes: 3, hints: 2, ms: 1500000 });
await expect(D, 'mystery: stats without a result', 'u1', [create('mysteryStats/u1', mstats('easy', 500))]);
await expect(D, 'mystery: first stats with extra points', 'u1', [create(solveRef('u1', 'easy'), m1), create('mysteryStats/u1', mstats('easy', m1.score + 1))]);
await expect(D, 'mystery: first stats with a long streak', 'u1', [create(solveRef('u1', 'easy'), m1), create('mysteryStats/u1', mstats('easy', m1.score, { streak: 9, bestStreak: 9 }))]);
await expect(D, 'mystery: first stats with an extra field', 'u1', [create(solveRef('u1', 'easy'), m1), create('mysteryStats/u1', mstats('easy', m1.score, { username: 'x' }))]);
await expect(D, 'mystery: player without a profile', 'u9', [create(solveRef('u9', 'easy'), solve('u9', 'nobody', 'easy')), create('mysteryStats/u9', mstats('easy', m1.score))]);
await expect(D, 'mystery: result that also raises Petdoku totals', 'u1', [create(solveRef('u1', 'easy'), m1), update('users/u1', { streak: 1, bestStreak: 1, lastDate: TODAY, lastGame: `${TODAY}_easy`, totalPoints: 99999, solved: 9 })]);
await expect(A, 'mystery: first result with its stats', 'u1', [create(solveRef('u1', 'easy'), m1), create('mysteryStats/u1', mstats('easy', m1.score))]);
await expect(D, 'mystery: same result again', 'u1', [create(solveRef('u1', 'easy'), m1), update('mysteryStats/u1', mstats('easy', m1.score * 2, { solved: 2 }))]);
await expect(D, 'mystery: later stats without a result', 'u1', [update('mysteryStats/u1', mstats('easy', m1.score * 2, { solved: 2 }))]);
await expect(D, 'mystery: later stats with too many points', 'u1', [create(solveRef('u1', 'hard'), m2), update('mysteryStats/u1', mstats('hard', m1.score + m2.score + 5, { solved: 2 }))]);
await expect(A, 'mystery: second result, wrong answers and hints, no speed bonus', 'u1', [create(solveRef('u1', 'hard'), m2), update('mysteryStats/u1', mstats('hard', m1.score + m2.score, { solved: 2 }))]);
await expect(A, 'mystery: result at the 50 point minimum', 'u2', [create(solveRef('u2', 'easy'), solve('u2', 'bob', 'easy', { mistakes: 200, hints: 200 }))]);
await expect(D, "mystery: another player's stats", 'u2', [update('mysteryStats/u1', { totalPoints: 1 })]);
await expect(D, 'mystery: edit a result', 'u1', [update(solveRef('u1', 'easy'), { score: 500 })]);
await expect(D, 'mystery: delete stats', 'u1', [{ delete: `${ROOT}/mysteryStats/u1` }]);
const badSolve = (label, set, level = 'moderate', o = {}) => expect(D, 'mystery: ' + label, 'u2', [create(solveRef('u2', level, o.date), solve('u2', o.name ?? 'bob', level, { ...o, set }))]);
await badSolve('score above what the solve allows', { score: 760, sortKey: 1240 * 1e6 });
await badSolve('rank key that does not match', { sortKey: 1 });
await badSolve('201 wrong answers', { mistakes: 201 });
await badSolve('level that does not match the board', { diff: 'hard' });
await badSolve('extra field', { note: 'x' });
await badSolve('text for a number', { hints: '<b>1</b>' });
await badSolve("someone else's username", {}, 'moderate', { name: 'alice' });
await expect(D, 'mystery: unknown level', 'u2', [create(solveRef('u2', 'insane'), solve('u2', 'bob', 'easy', { set: { diff: 'insane' } }))]);
await badSolve('last month', {}, 'moderate', { date: day(-30) });

// ---- heart counter: sent as an increment, as the app does ----
const hearts = (by, id = 'mysteryHearts') => ({ update: { name: `${ROOT}/counters/${id}`, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: [{ fieldPath: 'count', increment: val(by) }] });
await expect(D, 'hearts: first write above 500', 'u1', [hearts(501)]);
await expect(A, 'hearts: first write creates the counter', 'u1', [hearts(1)]);
await expect(A, 'hearts: another player adds 500', 'u2', [hearts(500)]);
await expect(D, 'hearts: 501 in one write', 'u2', [hearts(501)]);
await expect(D, 'hearts: adding nothing', 'u2', [hearts(0)]);
await expect(D, 'hearts: taking away', 'u2', [hearts(-1)]);
await expect(D, 'hearts: a fraction', 'u2', [hearts(1.5)]);
await expect(D, 'hearts: extra field', 'u2', [update('counters/mysteryHearts', { count: 502, note: 'x' })]);
await expect(D, 'hearts: another counter', 'u2', [hearts(1, 'other')]);
await expect(D, 'hearts: delete', 'u2', [{ delete: `${ROOT}/counters/mysteryHearts` }]);

// ---- nothing can be changed or removed afterwards ----
await expect(D, 'edit a result', 'u1', [update(`days/${TODAY}_level_easy/entries/u1`, { score: 500 })]);
await expect(D, 'delete a result', 'u1', [{ delete: `${ROOT}/days/${TODAY}_level_easy/entries/u1` }]);
await expect(D, 'write through the collection-group read rule', 'u1', [create('other/x/entries/u1', { uid: 'u1' })]);
await expect(D, 'write through the mystery collection-group read rule', 'u1', [create('other/x/solves/u1', { uid: 'u1' })]);
for (const [group, want] of [['entries', true], ['solves', true], ['other', false]]) { // Compare and restore read one player's results across days
  const q = { from: [{ collectionId: group, allDescendants: true }], where: { fieldFilter: { field: { fieldPath: 'uid' }, op: 'EQUAL', value: val('u1') } } };
  const r = await fetch(`http://${HOST}/v1/${ROOT}:runQuery`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token('u2')}` }, body: JSON.stringify({ structuredQuery: q }) });
  const found = r.ok && (await r.json()).some((x) => x.document); n++;
  if (found !== want) { failed++; console.log(`FAIL  read one player's results across days, ${group}: ${r.status}`); }
}
await expect(D, 'delete a username', 'u1', [{ delete: `${ROOT}/usernames/alice` }]);

console.log(`\n${n} rule checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
