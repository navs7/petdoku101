// Petdoku Mystery: what clues mean, how they are worded, and the deduction engine that grades boards and
// gives hints. No DOM, so scripts can test it.
//
// A puzzle: { n, rooms, names, obj, pets, clues, sol }
//   rooms  room index per cell              names  ROOMS index per room
//   obj    OBJECTS key per cell, or '.'     pets   ANIMALS index per pet
//   clues  one per pet; the last pet is the treats' owner, whose clue is always ['owner']
//   sol    cell per pet
// One pet per row and column. The owner's room holds exactly one other pet: the thief.

export const ROOMS = ['Kitchen', 'Lounge', 'Hallway', 'Garden', 'Playroom', 'Laundry', 'Attic', 'Sunroom', 'Pantry', 'Den'];
export const OBJECTS = {
  T: { name: 'table', block: true }, S: { name: 'shelf', block: true }, P: { name: 'plant', block: true }, B: { name: 'box', block: true },
  R: { name: 'rug' }, C: { name: 'cushion' }, K: { name: 'basket' },
};
// By ANIMALS index. The initials all differ, because notes on the board use them.
export const PET_NAMES = ['Miso', 'Biscuit', 'Clover', 'Ember', 'Domino', 'Honey', 'Truffle', 'Pip', 'Lily'];

const range = (n) => [...Array(n).keys()];
export const rowOf = (p, i) => (i / p.n) | 0;
export const colOf = (p, i) => i % p.n;
// Neighbours left, right, above, below; null outside the board.
const around = (p, i) => { const r = rowOf(p, i), c = colOf(p, i); return [c > 0 ? i - 1 : null, c < p.n - 1 ? i + 1 : null, r > 0 ? i - p.n : null, r < p.n - 1 ? i + p.n : null]; };

// ---- clue meanings ----
// Clues about squares only (decided without knowing where other pets are):
//   ['in', room] ['on', obj] ['by', obj] ['nby', obj] ['corner'] ['or', clue, clue]
// Clues about other pets:
//   ['only', obj] no other pet on that object   ['alone'] no other pet in the room   ['with', pet] same room
//   ['n'|'s'|'e'|'w', pet] any higher row / lower row / column to the right / column to the left
// ['and', clue, clue] joins two. beside = left, right, above or below, in the same room.
// corner = two walls of the room meet at the square.
export const parts = (c) => (c[0] === 'and' ? c.slice(1).flatMap(parts) : [c]);
export function fits(p, c, i) { // could a pet with this clue stand on square i, other pets ignored?
  const beside = (o) => around(p, i).some((j) => j != null && p.obj[j] === o && p.rooms[j] === p.rooms[i]);
  switch (c[0]) {
    case 'in': return p.rooms[i] === c[1];
    case 'on': case 'only': return p.obj[i] === c[1];
    case 'by': return beside(c[1]);
    case 'nby': return !beside(c[1]);
    case 'corner': { const [l, r, u, d] = around(p, i).map((j) => j == null || p.rooms[j] !== p.rooms[i]); return (l || r) && (u || d); }
    case 'or': return fits(p, c[1], i) || fits(p, c[2], i);
    case 'and': return fits(p, c[1], i) && fits(p, c[2], i);
    default: return true;
  }
}
export const standable = (p, i) => !OBJECTS[p.obj[i]]?.block;
// Does pet a's clue hold with these positions? Pets not placed yet (null) are skipped.
export function holds(p, a, pos) {
  const at = pos[a], others = range(p.n).filter((q) => q !== a && pos[q] != null), roomies = others.filter((q) => p.rooms[pos[q]] === p.rooms[at]).length;
  return parts(p.clues[a]).every((c) => {
    if (!fits(p, c, at)) return false;
    const q = pos[c[1]];
    switch (c[0]) {
      case 'only': return !others.some((o) => p.obj[pos[o]] === c[1]);
      case 'alone': return roomies === 0;
      case 'with': return q == null || p.rooms[q] === p.rooms[at];
      case 'n': return q == null || rowOf(p, at) < rowOf(p, q);
      case 's': return q == null || rowOf(p, at) > rowOf(p, q);
      case 'w': return q == null || colOf(p, at) < colOf(p, q);
      case 'e': return q == null || colOf(p, at) > colOf(p, q);
      case 'owner': return roomies === 1 || (roomies === 0 && others.length < p.n - 1);
      default: return true;
    }
  });
}

// Every solution up to `limit`, by plain search. Shares only the clue meanings with the engine below, so it
// is an independent check of it.
export function solveAll(p, limit = 2) {
  const cells = range(p.n * p.n).filter((i) => standable(p, i)), out = [], pos = Array(p.n).fill(null);
  const dom = p.clues.map((c) => cells.filter((i) => fits(p, c, i)));
  const rows = new Set(), cols = new Set();
  (function go(left) {
    if (out.length >= limit) return;
    if (!left.length) { out.push([...pos]); return; }
    let best = null, bd = null;
    for (const a of left) { const d = dom[a].filter((i) => !rows.has(rowOf(p, i)) && !cols.has(colOf(p, i))); if (!best || d.length < bd.length) { best = [a]; bd = d; } }
    const a = best[0], rest = left.filter((x) => x !== a);
    for (const i of bd) {
      pos[a] = i; rows.add(rowOf(p, i)); cols.add(colOf(p, i));
      if (range(p.n).every((b) => pos[b] == null || holds(p, b, pos))) go(rest);
      pos[a] = null; rows.delete(rowOf(p, i)); cols.delete(colOf(p, i));
    }
  })(range(p.n));
  return out;
}

// ---- deduction engine ----
// State: pos (cell per pet, or null), out (per pet, the set of squares ruled out by earlier steps) and
// fit (per pet, the squares its own clue allows; worked out once because it never changes).
export const newState = (p) => {
  const cells = range(p.n * p.n).filter((i) => standable(p, i));
  return { pos: Array(p.n).fill(null), out: range(p.n).map(() => new Set()), fit: p.clues.map((c) => cells.filter((i) => fits(p, c, i))) };
};
// Squares still open to pet a: its own clue, furniture, rows and columns of placed pets, earlier steps.
function openFor(p, st) {
  const rows = new Set(), cols = new Set();
  for (const i of st.pos) if (i != null) { rows.add(rowOf(p, i)); cols.add(colOf(p, i)); }
  const free = range(p.n * p.n).filter((i) => standable(p, i) && !rows.has(rowOf(p, i)) && !cols.has(colOf(p, i)));
  return { free, open: range(p.n).map((a) => (st.pos[a] != null ? [st.pos[a]] : st.fit[a].filter((i) => !st.out[a].has(i) && !rows.has(rowOf(p, i)) && !cols.has(colOf(p, i))))) };
}

// The next logical step, easiest kind first, or null when none is known.
//   { kind, tier, pet, cell }        a pet can be placed
//   { kind, tier, out: [[pet, cell]] , ... }  squares are ruled out
// Tiers: 1 Easy, 2 Moderate, 3 Hard.
export function nextStep(p, st, maxTier = 3) {
  const { free, open } = openFor(p, st), all = range(p.n), todo = all.filter((a) => st.pos[a] == null), owner = p.n - 1;
  if (!todo.length) return null;
  const placed = (a) => st.pos[a] != null, R = (i) => rowOf(p, i), C = (i) => colOf(p, i), room = (i) => p.rooms[i];
  const lines = [['row', R], ['column', C]];
  // a rule-out step, or null if it would change nothing
  const cut = (kind, tier, info, pets, bad) => { const out = pets.filter((a) => !placed(a)).flatMap((a) => open[a].filter((i) => bad(i, a)).map((i) => [a, i])); return out.length ? { kind, tier, ...info, out } : null; };
  const same = (a, f) => (open[a].length && open[a].every((i) => f(i) === f(open[a][0])) ? f(open[a][0]) : null);
  let s;

  // tier 1: a pet, row or column has one square left; "the only pet on a rug" keeps the others off rugs
  for (const a of todo) if (open[a].length === 1) return { kind: 'pet', tier: 1, pet: a, cell: open[a][0] };
  for (const [name, f] of lines) for (const k of all) {
    const can = todo.flatMap((a) => open[a].filter((i) => f(i) === k).map((i) => [a, i]));
    if (can.length === 1) return { kind: 'line', tier: 1, line: name, at: k, pet: can[0][0], cell: can[0][1] };
  }
  for (const a of all) for (const c of parts(p.clues[a])) if (c[0] === 'only' && (s = cut('only', 1, { by: a, obj: c[1] }, all.filter((q) => q !== a), (i) => p.obj[i] === c[1]))) return s;
  for (const [name, f] of lines) for (const k of all) {
    const f1 = free.filter((i) => f(i) === k), g = name === 'row' ? C : R;
    if (f1.length === 1 && (s = cut('square', 1, { line: name, at: k, cell: f1[0] }, todo, (i) => i !== f1[0] && g(i) === g(f1[0])))) return s;
  }
  if (maxTier < 2) return null;

  // tiers 2 and 3: clues about another pet, from a placed pet (2) or from the squares still open to it (3)
  const relation = (tier) => {
    for (const a of all) for (const c of parts(p.clues[a])) {
      const src = (q) => (tier === 2 ? placed(q) : !placed(q)), info = (by, pet) => ({ by, pet, clue: a });
      const [k, b] = c;
      if ('nsew'.includes(k)) {
        const f = k === 'n' || k === 's' ? R : C, less = k === 'n' || k === 'w';
        const lo = (q) => Math.min(...open[q].map(f)), hi = (q) => Math.max(...open[q].map(f));
        const under = (x, y) => cut('relation', tier, info(y, x), [x], (i) => f(i) >= hi(y)), over = (x, y) => cut('relation', tier, info(y, x), [x], (i) => f(i) <= lo(y));
        if (src(b) && (s = less ? under(a, b) : over(a, b))) return s;
        if (src(a) && (s = less ? over(b, a) : under(b, a))) return s;
      } else if (k === 'with') {
        for (const [x, y] of [[a, b], [b, a]]) { const ok = new Set(open[y].map(room)); if (src(y) && (s = cut('relation', tier, info(y, x), [x], (i) => !ok.has(room(i))))) return s; }
      } else if (k === 'alone') {
        for (const q of all) if (q !== a && src(q) && same(q, room) != null && (s = cut('relation', tier, info(q, a), [a], (i) => room(i) === same(q, room)))) return s;
        if (src(a) && same(a, room) != null && (s = cut('relation', tier, info(a, null), all.filter((q) => q !== a), (i) => room(i) === same(a, room)))) return s;
      }
    }
    return null;
  };
  if ((s = relation(2))) return s;
  // all of a pet's squares are in one row or column, so nobody else is there
  for (const a of todo) for (const [name, f] of lines) { const k = same(a, f); if (k != null && (s = cut('lock', 2, { by: a, line: name, at: k }, all.filter((q) => q !== a), (i) => f(i) === k))) return s; }
  // the owner's room holds exactly two
  const inRoom = (k) => all.filter((a) => a !== owner && same(a, room) === k), maybe = (k) => all.filter((a) => a !== owner && open[a].some((i) => room(i) === k));
  for (const k of range(p.names.length)) {
    if (inRoom(k).length > 1 && (s = cut('full', 2, { room: k, pets: inRoom(k) }, [owner], (i) => room(i) === k))) return s;
    if (!maybe(k).length && (s = cut('empty', 2, { room: k }, [owner], (i) => room(i) === k))) return s;
  }
  const home = same(owner, room);
  if (home != null) {
    const t = inRoom(home), m = maybe(home);
    if (t.length === 1 && (s = cut('two', 2, { room: home, by: t[0] }, all.filter((a) => a !== owner && a !== t[0]), (i) => room(i) === home))) return s;
    if (m.length === 1 && (s = cut('thief', 2, { room: home, by: m[0] }, m, (i) => room(i) !== home))) return s;
  }
  if (maxTier < 3) return null;

  if ((s = relation(3))) return s;
  for (const [name, f] of lines) for (const a of todo) for (const b of todo) { // two pets share two lines
    if (b <= a) continue;
    const ks = [...new Set([...open[a], ...open[b]].map(f))].sort((x, y) => x - y);
    if (ks.length === 2 && (s = cut('pair', 3, { line: name, at: ks, pets: [a, b] }, all.filter((q) => q !== a && q !== b), (i) => ks.includes(f(i))))) return s;
  }
  for (const [name, f] of lines) for (const k of all) { // only one pet can use this line
    const can = todo.filter((a) => open[a].some((i) => f(i) === k));
    if (can.length === 1 && (s = cut('needs', 3, { line: name, at: k, by: can[0] }, can, (i) => f(i) !== k))) return s;
  }
  return null;
}
export function applyStep(st, s) {
  if (s.cell != null && s.pet != null) st.pos[s.pet] = s.cell; else for (const [a, i] of s.out) st.out[a].add(i);
}
// Solves from the start with the engine alone: { solved, tier, count: steps per tier, kinds, steps, pos,
// left: open squares beyond one per pet when the engine stopped }.
export function gradeMystery(p, maxTier = 3) {
  const st = newState(p), steps = [], count = [0, 0, 0, 0], kinds = {};
  for (let s; (s = nextStep(p, st, maxTier)); steps.push(s)) { applyStep(st, s); count[s.tier]++; kinds[s.kind] = (kinds[s.kind] || 0) + 1; }
  return { solved: st.pos.every((i) => i != null), tier: count.findLastIndex((k) => k > 0), count, kinds, steps, pos: st.pos, left: openFor(p, st).open.reduce((t, o) => t + o.length - 1, 0) };
}
// Easy: nothing above tier 1. Moderate: at least two tier 2 steps. Hard: at least two tier 3 steps.
export const MYSTERY_BANDS = {
  easy: (g) => g.solved && g.tier === 1,
  moderate: (g) => g.solved && g.tier === 2 && g.count[2] >= 2,
  hard: (g) => g.solved && g.tier === 3 && g.count[3] >= 2,
};

// ---- wording ----
const an = (o) => `a ${OBJECTS[o].name}`;
const DIR = { n: 'north of', s: 'south of', e: 'east of', w: 'west of' };
export const petName = (p, a) => PET_NAMES[p.pets[a]];
export const roomName = (p, k) => ROOMS[p.names[k]];
function phrase(p, c) {
  switch (c[0]) {
    case 'in': return `in the ${roomName(p, c[1])}`;
    case 'on': return `on ${an(c[1])}`;
    case 'by': return `beside ${an(c[1])}`;
    case 'nby': return `not beside ${an(c[1])}`;
    case 'corner': return 'in a corner of a room';
    case 'only': return `the only pet on ${an(c[1])}`;
    case 'alone': return 'alone in a room';
    case 'with': return `in the same room as ${petName(p, c[1])}`;
    case 'or': return `either ${phrase(p, c[1])} or ${phrase(p, c[2])}`;
    case 'and': return `${phrase(p, c[1])}${c[2][0] === 'nby' ? ', but ' : ' and '}${phrase(p, c[2])}`;
    default: return `${DIR[c[0]]} ${petName(p, c[1])}`;
  }
}
export const clueText = (p, a) => (p.clues[a][0] === 'owner' ? 'Your treats! Alone with the thief.' : `${phrase(p, p.clues[a]).replace(/^./, (c) => c.toUpperCase())}.`);
export function stepText(p, s) {
  const N = (a) => petName(p, a), sq = (i) => `row ${rowOf(p, i) + 1}, column ${colOf(p, i) + 1}`;
  switch (s.kind) {
    case 'pet': return `${N(s.pet)} has one square left: ${sq(s.cell)}.`;
    case 'line': return `Only ${N(s.pet)} can be in ${s.line} ${s.at + 1}, on one square: ${sq(s.cell)}.`;
    case 'only': return `${N(s.by)} was the only pet on ${an(s.obj)}, so no other pet was on one.`;
    case 'square': return `${s.line === 'row' ? 'Row' : 'Column'} ${s.at + 1} has one free square, so some pet is at ${sq(s.cell)}. The rest of its ${s.line === 'row' ? 'column' : 'row'} is empty.`;
    case 'relation': return `${N(s.clue)} was ${phrase(p, p.clues[s.clue])}. That rules out squares for ${s.pet == null ? 'every other pet' : N(s.pet)}.`;
    case 'lock': return `${N(s.by)} must be in ${s.line} ${s.at + 1}, so no other pet is there.`;
    case 'full': return `The ${roomName(p, s.room)} already has ${s.pets.map(N).join(' and ')}, so the owner was not there.`;
    case 'empty': return `No suspect can be in the ${roomName(p, s.room)}, so the owner was not there.`;
    case 'two': return `The owner and ${N(s.by)} are both in the ${roomName(p, s.room)}, so no other pet was there.`;
    case 'thief': return `The owner was in the ${roomName(p, s.room)}, and only ${N(s.by)} can be the other pet there.`;
    case 'pair': return `${s.pets.map(N).join(' and ')} fill ${s.line}s ${s.at[0] + 1} and ${s.at[1] + 1} between them, so no other pet is there.`;
    case 'needs': return `Only ${N(s.by)} can be in ${s.line} ${s.at + 1}.`;
    default: return '';
  }
}

// ---- levels, storage, scoring ----
export const MYSTERY_LEVELS = {
  easy: { name: 'Easy', size: 6, base: 300 },
  moderate: { name: 'Moderate', size: 7, base: 550 },
  hard: { name: 'Hard', size: 9, base: 800 },
};
export const MAX_WRONG = 200, MAX_HINTS = 200; // the most a result may report (firestore.rules has the same limits)
// Boards in mystery.json keep rooms, names, furniture and pets as strings of one character each.
export const pack = (p) => ({ n: p.n, r: p.rooms.join(''), m: p.names.join(''), o: p.obj.join(''), p: p.pets.join(''), c: p.clues, s: p.sol });
export const unpack = (e) => ({ n: e.n, rooms: [...e.r].map(Number), names: [...e.m].map(Number), obj: [...e.o], pets: [...e.p].map(Number), clues: e.c, sol: e.s });
// The board with the player's own animal as the owner of the treats. If another pet had that animal, the two
// swap. Clues, squares and saved games go by pet number, so only faces and names change.
export function withOwner(p, animal) {
  const own = p.n - 1;
  return { ...p, pets: p.pets.map((x, a) => (a === own ? animal : x === animal ? p.pets[own] : x)) };
}
export const thiefOf = (p) => p.sol.findIndex((i, a) => a < p.n - 1 && p.rooms[i] === p.rooms[p.sol[p.n - 1]]);

const speedBonus = (ms) => Math.max(0, Math.round(200 - ms / 3000));
export function scoreMystery(level, { ms, mistakes, hints }) {
  const score = Math.max(50, MYSTERY_LEVELS[level].base + speedBonus(ms) - 75 * (mistakes + hints)), slips = mistakes + hints;
  return { score, sortKey: (2000 - score) * 1e6 + Math.min(ms, 999999), stars: slips === 0 ? 3 : slips <= 2 ? 2 : 1 };
}
// Restoring results. h: this browser's history { date: { level: result } }; list: the server's results.
export const isMissing = (h, solved) => Object.values(h).flatMap(Object.values).filter((r) => !r.practice && r.sent).length < (solved || 0);
// The server's copy wins, also over a practice result; everything else in h stays.
export function mergeResults(h, list, levelFor) {
  for (const { date, game, score, sortKey, ms, mistakes, hints, stars } of list) (h[date] ||= {})[game] = { score, sortKey, ms, mistakes, hints, stars, level: levelFor(date), practice: false, sent: true };
  return h;
}
// How a score was built, for display: lines that always add up to the recorded score.
export function mysteryParts(level, { score, ms, mistakes, hints }) {
  const { name, base } = MYSTERY_LEVELS[level], many = (k, one, more = one + 's') => `${k} ${k === 1 ? one : more}`;
  const raw = base + speedBonus(ms) - 75 * (mistakes + hints), lines = [[`${name} base`, base], ['Speed bonus', raw < 50 ? speedBonus(ms) : score - base + 75 * (mistakes + hints)]];
  if (mistakes) lines.push([many(mistakes, 'wrong answer'), -75 * mistakes]);
  if (hints) lines.push([many(hints, 'hint'), -75 * hints]);
  if (raw < 50) lines.push(['Minimum score', 50 - raw]);
  return { lines, total: score };
}
