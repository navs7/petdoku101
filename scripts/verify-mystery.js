// Checks every board in public/mystery.json: legal squares, one pet per row and column, true clues, two pets
// in the owner's room, exactly one solution (by plain search, not the deduction engine), solved by the
// engine alone inside the level's band and from any set of correct pets, no clue that names the thief. Also checks the score breakdown.
import { isMissing } from '../public/js/compare.js';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as M from '../public/js/mystery-rules.js';
import { mulberry32, hashSeed } from '../public/js/puzzle.js';

const bank = JSON.parse(readFileSync(new URL('../public/mystery.json', import.meta.url), 'utf8'));
const levels = Object.keys(M.MYSTERY_LEVELS);

// Players place pets in any order, so hints must finish the board from any set of correct pets.
function hintsFinish(p, seed) {
  const rand = mulberry32(hashSeed(seed));
  return [0.15, 0.3, 0.5, 0.75].every((share) => {
    const st = M.newState(p); st.pos = p.sol.map((i) => (rand() < share ? i : null));
    for (let s; (s = M.nextStep(p, st));) M.applyStep(st, s);
    return st.pos.join() === p.sol.join();
  });
}

function check(level, e) {
  const p = M.unpack(e), { n, sol, clues } = p, N = n * n, size = (l) => new Set(l).size, own = n - 1;
  const g = M.gradeMystery(p, 3), found = M.solveAll(p, 2);
  // replay the engine's steps: nothing it rules out may be part of the solution
  const sound = g.steps.every((s) => (s.cell != null && s.pet != null ? sol[s.pet] === s.cell : s.out.every(([a, i]) => sol[a] !== i)));
  const connected = p.names.every((_, k) => {
    const cells = p.rooms.flatMap((r, i) => (r === k ? [i] : [])), seen = new Set([cells[0]]);
    for (const i of seen) for (const j of cells) if (Math.abs(M.rowOf(p, i) - M.rowOf(p, j)) + Math.abs(M.colOf(p, i) - M.colOf(p, j)) === 1) seen.add(j);
    return seen.size === cells.length;
  });
  // the player's animal is always the owner: still one of each animal, and nobody else changes
  const own9 = [...Array(9).keys()].every((x) => { const q = M.withOwner(p, x).pets; return q[own] === x && size(q) === n && q.filter((y, a) => y !== p.pets[a]).length <= 2; });
  return {
    owner: own9, size: n === M.MYSTERY_LEVELS[level].size && p.rooms.length === N && p.obj.length === N && sol.length === n && clues.length === n && size(p.pets) === n && size(p.names) === p.names.length,
    rooms: connected, legal: sol.every((i) => M.standable(p, i)) && size(sol.map((i) => M.rowOf(p, i))) === n && size(sol.map((i) => M.colOf(p, i))) === n,
    clues: sol.every((_, a) => M.holds(p, a, sol)) && clues[own][0] === 'owner', fair: !clues.some((c) => M.parts(c).some((x) => x[0] === 'with' && x[1] === own)),
    unique: found.length === 1 && found[0].join() === sol.join(), logic: g.solved && g.pos.join() === sol.join() && sound, band: M.MYSTERY_BANDS[level](g), hints: hintsFinish(p, `${level}-${e.s}`),
    text: clues.every((_, a) => !/undefined|null/.test(M.clueText(p, a))) && g.steps.every((s) => { const t = M.stepText(p, s); return t && !/undefined|null|NaN/.test(t); }),
  };
}

if (!isMainThread) {
  for (const { level, k } of workerData) {
    const res = check(level, bank[level][k]), wrong = Object.keys(res).filter((x) => !res[x]);
    parentPort.postMessage(wrong.length ? `FAIL ${level} ${k + 1}: ${wrong.join(', ')}` : '');
  }
} else {
  let bad = 0, total = 0; const t0 = Date.now();
  for (const level of levels) if (bank[level]?.length !== 365) { bad++; console.log('FAIL', level, 'does not have 365 boards'); }
  for (const level of levels) for (const ms of [0, 1499, 1500, 90000, 599999, 600001, 5e6]) for (const mistakes of [0, 1, 9]) for (const hints of [0, 1, 4]) {
    const r = M.scoreMystery(level, { ms, mistakes, hints }), { lines, total: sum } = M.mysteryParts(level, { ...r, ms, mistakes, hints });
    if (lines.reduce((t, l) => t + l[1], 0) !== r.score || sum !== r.score) { bad++; console.log('FAIL score', level, ms, mistakes, hints); }
  }
  // Restoring results: what counts as missing, and what a merge may and may not replace.
  const res = (score, o = {}) => ({ score, sortKey: 1, ms: 1000, mistakes: 0, hints: 0, stars: 3, ...o }), day = '2027-01-02', is = (label, ok) => { if (!ok) { bad++; console.log('FAIL restore:', label); } };
  is('empty history', isMissing({}, 1) && !isMissing({}, 0) && !isMissing({}, undefined));
  is('complete history', !isMissing({ [day]: { easy: res(1, { sent: true }) } }, 1));
  is('practice and unsent results do not count as sent', isMissing({ [day]: { easy: res(1, { practice: true }), hard: res(2) } }, 1));
  const h = M.mergeResults({ [day]: { easy: res(1, { practice: true }), hard: res(2, { practice: false }) } }, [{ date: day, game: 'easy', ...res(400) }, { date: '2027-01-01', game: 'moderate', ...res(500) }], () => 7);
  is('server result replaces practice', h[day].easy.score === 400 && h[day].easy.practice === false && h[day].easy.sent && h[day].easy.level === 7);
  is('unsent result is kept, still unsent', h[day].hard.score === 2 && !h[day].hard.sent);
  is('other days are added, and nothing is missing after', h['2027-01-01'].moderate.score === 500 && !isMissing(h, 2));
  const jobs = levels.flatMap((level) => (bank[level] || []).map((_, k) => ({ level, k }))), W = Math.max(1, Math.min(cpus().length - 1, 12));
  await Promise.all(Array.from({ length: W }, (_, w) => new Promise((ok, no) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % W === w) });
    worker.on('message', (m) => { total++; if (m) { bad++; console.log(m); } });
    worker.on('error', no); worker.on('exit', ok);
  })));
  if (total !== jobs.length) { bad++; console.log('FAIL only', total, 'of', jobs.length, 'checked'); }
  console.log(`${total} mystery boards checked in ${Math.round((Date.now() - t0) / 1000)}s, failures: ${bad}`);
  process.exit(bad ? 1 : 0);
}
