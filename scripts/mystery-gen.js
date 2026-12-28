// Seeded generator for Petdoku Mystery boards. Not shipped to players: the boards are built once.
import { mulberry32, hashSeed } from '../public/js/puzzle.js';
import { ROOMS, OBJECTS, MYSTERY_BANDS, fits, standable, holds, gradeMystery, parts } from '../public/js/mystery-rules.js';

export const LEVELS = {
  easy: { n: 6, rooms: 4, tier: 1, exact: 2 },     // exact: how many suspects may have a clue that fits one square only
  moderate: { n: 7, rooms: 5, tier: 2, exact: 1 },
  hard: { n: 9, rooms: 7, tier: 3, exact: 0 },
};
const SCENES = 3000, TRIES = 150;

const tools = (rng) => {
  const int = (n) => Math.floor(rng() * n), pick = (l) => l[int(l.length)];
  const shuffle = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return { rng, int, pick, shuffle };
};
const near = (n, i) => { const r = (i / n) | 0, c = i % n; return [c > 0 && i - 1, c < n - 1 && i + 1, r > 0 && i - n, r < n - 1 && i + n].filter((j) => j !== false); };

// Rooms, furniture and pets, or null when the pets do not fit the owner rule.
function scene({ n, rooms: k }, { int, pick, shuffle, rng }) {
  const N = n * n, rooms = Array(N).fill(-1), size = Array(k).fill(1);
  shuffle([...Array(N).keys()]).slice(0, k).forEach((i, r) => { rooms[i] = r; });
  for (let left = N - k; left > 0;) { // smaller rooms grow first, so sizes stay close
    const order = [...Array(k).keys()].sort((a, b) => size[a] + rng() * 5 - size[b] - rng() * 5);
    for (const r of order) {
      const edge = [...new Set(rooms.flatMap((x, i) => (x === r ? near(n, i).filter((j) => rooms[j] < 0) : [])))];
      if (!edge.length) continue;
      // prefer squares that touch the room more than once: compact rooms read better
      const w = edge.map((j) => near(n, j).filter((q) => rooms[q] === r).length), best = Math.max(...w);
      const j = pick(edge.filter((_, x) => w[x] === best)); rooms[j] = r; size[r]++; left--; break;
    }
  }
  if (Math.min(...size) < 4) return null;
  // furniture: blocks about a quarter of the squares; some tables and rugs are two squares long
  const obj = Array(N).fill('.'), want = { block: Math.round(N * .26), soft: Math.round(N * .24) };
  for (const [kind, keys] of [['block', 'TSPB'], ['soft', 'RCK']]) {
    for (let t = 0; t < 200 && want[kind] > 0; t++) {
      const i = int(N), o = pick([...keys]); if (obj[i] !== '.') continue;
      obj[i] = o; want[kind]--;
      if ('TR'.includes(o) && want[kind] > 0) { const j = near(n, i).filter((q) => obj[q] === '.' && rooms[q] === rooms[i]); if (j.length) { obj[pick(j)] = o; want[kind]--; } }
    }
  }
  const p = { n, rooms, names: shuffle(ROOMS.map((_, i) => i)).slice(0, k), obj, pets: shuffle([...Array(9).keys()]).slice(0, n), clues: [], sol: [] };
  for (let t = 0; t < 60; t++) {
    const cells = shuffle([...Array(n).keys()]).map((c, r) => r * n + c);
    if (!cells.every((i) => standable(p, i))) continue;
    const pairs = cells.filter((i) => cells.filter((j) => rooms[j] === rooms[i]).length === 2);
    if (!pairs.length) continue;
    const own = pick(pairs); p.sol = [...shuffle(cells.filter((i) => i !== own)), own];
    return p;
  }
  return null;
}

// Every clue that is true of suspect a, grouped by kind so that common kinds do not crowd out rare ones.
function trueClues(p, a, tier) {
  const at = p.sol[a], owner = p.n - 1, objs = Object.keys(OBJECTS), here = p.obj[at], ok = (c) => fits(p, c, at), g = {};
  const add = (k, l) => { if (l.length) g[k] = l; };
  const inn = ['in', p.rooms[at]], by = objs.filter((o) => OBJECTS[o].block && p.obj.includes(o)).map((o) => ['by', o]), beside = by.filter(ok), on = OBJECTS[here] ? [['on', here]] : [];
  const nby = by.filter((c) => !ok(c)).map(([, o]) => ['nby', o]).filter(([, o]) => p.obj.some((x, i) => x === o && p.rooms[i] === p.rooms[at]));
  add('in', [inn]); add('on', on); add('by', beside);
  add('nby', nby.map((c) => ['and', inn, c]));
  if (ok(['corner'])) add('corner', [['corner'], ['and', inn, ['corner']]]);
  add('both', [...beside.map((c) => ['and', inn, c]), ...on.map((c) => ['and', inn, c]), ...on.flatMap((c) => beside.map((d) => ['and', c, d]))]);
  add('or', beside.flatMap((c) => by.filter((d) => d[1] !== c[1]).map((d) => (c[1] < d[1] ? ['or', c, d] : ['or', d, c]))));
  const test = (c) => holds({ ...p, clues: Object.assign([...p.clues], { [a]: c }) }, a, p.sol);
  add('only', on.map(([, o]) => ['only', o]).filter(test));
  if (tier > 1) {
    const suspects = [...Array(p.n).keys()].filter((q) => q !== a);
    const dirs = suspects.flatMap((q) => [...'nsew'].map((d) => [d, q])).filter(test);
    add('dir', dirs); add('dirOn', dirs.flatMap((c) => [...on, ...beside].map((d) => ['and', d, c])));
    // never "in the same room as the owner": that names the thief
    add('with', suspects.filter((q) => q !== owner).map((q) => ['with', q]).filter(test));
    add('alone', [['alone']].filter(test));
  }
  return g;
}

export function generateMystery(level, seed) {
  const L = LEVELS[level], T = tools(mulberry32(hashSeed(seed)));
  for (let s = 0, tries = 0; s < SCENES; s++) {
    const p = scene(L, T); if (!p) continue;
    const spots = (c) => p.obj.reduce((k, _, i) => k + (standable(p, i) && fits(p, c, i)), 0);
    const pool = p.sol.slice(0, -1).map((_, a) => trueClues(p, a, L.tier));
    const draw = (a) => T.pick(T.pick(Object.values(pool[a])));
    p.clues = [...pool.map((_, a) => draw(a)), ['owner']];
    // How far these clues are from an acceptable board (0 = accept).
    const judge = () => {
      const g = gradeMystery(p, L.tier), sus = p.clues.slice(0, -1), kinds = sus.map((c) => parts(c).map((x) => x[0]).join());
      const same = Math.max(...kinds.map((k) => kinds.filter((x) => x === k).length)), exact = sus.filter((c) => spots(c) === 1).length;
      const dir = (c) => parts(c).filter((x) => 'nsew'.includes(x[0])).map((x) => x[1]);
      const mutual = sus.some((c, a) => dir(c).some((q) => q < sus.length && dir(sus[q]).includes(a))); // A north of B and B south of A
      const cost = (g.solved ? 0 : 100 + g.left) + (g.solved && !MYSTERY_BANDS[level](g) ? 20 : 0) + 5 * Math.max(0, same - 2) + 5 * Math.max(0, exact - L.exact) + (mutual ? 5 : 0);
      return { g, cost };
    };
    let now = judge();
    for (let t = 0; t < TRIES; t++) {
      if (!now.cost) return { ...p, scenes: s + 1, tries, grade: now.g };
      tries++;
      const open = now.g.pos.map((x, a) => (x == null ? a : -1)).filter((a) => a >= 0 && a < p.n - 1);
      const a = open.length && T.rng() < .7 ? T.pick(open) : T.int(p.n - 1), old = p.clues[a];
      p.clues[a] = draw(a);
      const next = judge();
      if (next.cost <= now.cost) now = next; else p.clues[a] = old; // keep only changes that do not make it worse
    }
  }
  throw new Error('no board for ' + seed);
}
