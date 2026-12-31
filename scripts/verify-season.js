// Checks the season calendar, the leaderboard periods and that every pet has an accessory for each season.
import { seasonFor, greeting, costume, SEASONS } from '../public/js/season.js';
import { THEMES, seasonOn, periodOf, before, after, justEnded, seasonDay, seasonTally, seasonBadges, recapSeason, extraLife, lifeProgress } from '../public/js/periods.js';
import { addDays } from '../public/js/puzzle.js';
import { readFileSync } from 'node:fs';
import { ANIMALS } from '../public/js/pets.js';

let checks = 0, bad = 0;
const expect = (label, got, want) => { checks++; if (got !== want) { bad++; console.error(`FAIL ${label}: got ${got}, want ${want}`); } };

for (const [date, want] of [
  ['2026-11-30', null], ['2026-12-14', null], ['2026-12-15', 'christmas'], ['2026-12-25', 'christmas'], ['2026-12-27', 'christmas'],
  ['2026-12-28', 'newyear'], ['2026-12-31', 'newyear'], ['2027-01-01', 'newyear'], ['2027-01-02', 'frost'], ['2027-02-20', 'frost'], ['2027-02-21', 'blossom'],
  ['2027-06-15', 'monsoon'], ['2027-12-17', 'lanterns'], ['2027-12-18', 'christmas'], ['2027-12-27', 'christmas'], ['2027-12-28', 'newyear'], ['2028-01-01', 'newyear'],
  ['2028-01-02', 'frost'], ['2028-12-16', 'lanterns'], ['2028-12-17', 'christmas'], // a leap year ends the seasons one day earlier
]) expect(date, seasonFor(date), want);

// every day of 2027 has one look: seven seasons of 50 days, 10 days of Christmas, 5 of New Year
const count = {};
for (let d = new Date(Date.UTC(2027, 0, 1)); d.getUTCFullYear() === 2027; d.setUTCDate(d.getUTCDate() + 1)) { const s = seasonFor(d.toISOString().slice(0, 10)); count[s] = (count[s] || 0) + 1; }
for (const t of THEMES) expect(`${t.name} days`, count[t.id], 50);
expect('Christmas days', count.christmas, 10);
expect('New Year days', count.newyear, 5);

// ---- leaderboard periods ----
const span = (p) => p && `${p.from} ${p.to}`;
for (const [kind, day, want] of [
  ['week', '2026-12-30', '2026-12-28 2027-01-03'], ['week', '2026-12-28', '2026-12-28 2027-01-03'], ['week', '2027-01-03', '2026-12-28 2027-01-03'],
  ['month', '2026-12-31', '2026-12-01 2026-12-31'], ['month', '2028-02-10', '2028-02-01 2028-02-29'], ['year', '2027-05-05', '2027-01-01 2027-12-31'],
  ['season', '2026-12-30', null], ['season', '2027-01-01', null], ['season', '2027-01-02', '2027-01-02 2027-02-20'],
  ['season', '2027-12-25', '2027-10-29 2027-12-17'], ['season', '2028-01-01', '2027-10-29 2027-12-17'], // between seasons: the last one
]) expect(`${kind} of ${day}`, span(periodOf(kind, day)), want);
expect('no season before 2027', seasonOn('2026-06-01'), null);
for (const kind of ['week', 'month', 'season', 'year']) for (const day of ['2027-03-10', '2027-12-17', '2028-01-05']) {
  const p = periodOf(kind, day); expect(`${kind} ${day}: next, then back`, span(before(after(p))), span(p));
}
expect('after the last season comes the next year', span(after(periodOf('season', '2027-12-20'))), '2028-01-02 2028-02-20');
expect('before the first season', before(periodOf('season', '2027-01-05')), null);
for (const [day, want] of [
  ['2026-12-31', ''], ['2027-01-01', 'year 2026-01-01, month 2026-12-01'], ['2027-01-03', 'year 2026-01-01, month 2026-12-01'], ['2027-01-04', ''], ['2027-02-20', ''], ['2027-02-21', 'season 2027-01-02'],
  ['2027-02-23', 'season 2027-01-02'], ['2027-02-24', ''], ['2027-06-01', 'season 2027-04-12, month 2027-05-01'], ['2027-12-18', 'season 2027-10-29'], ['2027-12-21', ''], ['2028-01-02', 'year 2027-01-01, month 2027-12-01'],
]) expect(`champions on ${day}`, justEnded(day).map((p) => `${p.kind} ${p.from}`).join(', '), want);

// ---- each query of `totals` in backend.js needs its own index, which the emulator does not check ----
const { indexes } = JSON.parse(readFileSync(new URL('../firestore.indexes.json', import.meta.url)));
const have = indexes.map((x) => [x.collectionGroup, ...x.fields.map((f) => f.fieldPath)].join(' '));
for (const want of ['entries uid date score', 'entries uid diff date score', 'entries uid mode date score', 'solves uid date score', 'solves uid diff date score']) expect(`index ${want}`, have.includes(want), true);

expect('greeting in December', greeting('newyear', '2026-12-28'), 'Happy New Year 2027');
expect('greeting in January', greeting('newyear', '2027-01-01'), 'Happy New Year 2027');
expect('Christmas greeting', greeting('christmas', '2026-12-20'), 'Merry Christmas');
expect('season greeting', greeting('blossom', '2027-03-01'), 'Season 2: Blossom, 41 days left');
expect('season previewed out of its time', greeting('blossom', '2027-06-01'), 'Season 2: Blossom');
expect('no greeting', greeting(null, '2027-02-01'), '');

// ---- a player's own season ----
const play = (from, n, r = {}) => [...Array(n)].map((_, i) => ({ date: addDays(from, i), game: 'easy', score: 100, ms: 60000, mistakes: 1, hints: 0, ...r }));
const badge = (rows, name) => { const b = seasonBadges(rows, 'puzzle').find((x) => x[1] === name); return `${b[3]}/${b[4]}`; };
const frost = seasonOn('2027-01-02');
expect('season badges', seasonBadges([], 'puzzle').length, 12);
expect('nothing earned without results', seasonBadges([], 'puzzle').some((b) => b[3] >= b[4]), false);
for (const [day, n, left] of [['2027-01-02', 1, '49 days left'], ['2027-02-19', 49, '1 day left'], ['2027-02-20', 50, 'last day']]) expect(`day ${day}`, JSON.stringify(seasonDay(frost, day)), JSON.stringify({ n, left }));
expect('19 days', badge(play('2027-01-03', 19), 'Frost friend'), '19/20');
expect('20 days', badge(play('2027-01-03', 20), 'Frost friend'), '20/20');
expect('several games on one day are one day', badge([...play('2027-01-03', 10), ...play('2027-01-03', 10, { game: 'hard' })], 'Frost friend'), '10/20');
expect('two years are not added up', badge([...play('2027-01-03', 15), ...play('2028-01-03', 15)], 'Frost friend'), '15/20');
expect('days before the first season do not count', badge(play('2026-12-10', 23), 'Frost friend'), '0/20');
expect('across two seasons', badge(play('2027-02-11', 20), 'Season regular'), '10/40');
expect('opening day', badge(play('2027-02-21', 1), 'Opening day'), '1/1');
expect('not the opening day', badge(play('2027-02-22', 1), 'Opening day'), '0/1');
expect('all 50 days', badge(play('2027-01-02', 50), 'Every single day'), '50/50');
expect('goals just missed', badge([...play('2027-01-02', 19), ...play('2027-01-02', 9, { mistakes: 0 }), ...play('2027-01-02', 4, { game: 'hard' })], 'Goal getter'), '0/3');
expect('goals just reached', badge([...play('2027-01-02', 20), ...play('2027-01-02', 10, { mistakes: 0 }), ...play('2027-01-02', 5, { game: 'hard' })], 'Goal getter'), '3/3');
expect('all seven', badge(THEMES.flatMap((_, i) => play(addDays('2027-01-02', i * 50), 20)), 'All year round'), '7/7');
const tally = seasonTally([...play('2027-01-02', 2), ...play('2027-01-03', 1, { score: 250, ms: 30000 }), ...play('2027-02-21', 1, { score: 999 })], frost);
expect('season tally', [tally.solved, tally.days, tally.points, ...tally.best, tally.fastest].join(' '), '3 2 450 2027-01-03 350 30000');
for (const [day, want] of [['2026-12-30', null], ['2027-01-02', null], ['2027-02-20', null], ['2027-02-21', '2027-01-02'], ['2027-02-27', '2027-01-02'], ['2027-02-28', null], ['2027-12-17', null], ['2027-12-18', '2027-10-29'], ['2028-01-01', '2027-10-29'], ['2028-01-02', null]]) expect(`recap on ${day}`, recapSeason(day)?.from ?? null, want);

// ---- the extra life for 10 days in a row ----
const life = (rows, day) => { const x = extraLife(rows, day); return x ? `${x.when} ${x.n}` : 'none'; };
const ten = play('2027-01-05', 10); // 5 to 14 January
expect('9 days', life(play('2027-01-05', 9), '2027-01-13'), 'none');
expect('the 10th day', life(ten, '2027-01-14'), 'tomorrow 10');
expect('the day after, before playing', life(ten, '2027-01-15'), 'today 10');
expect('the day after, once played', life(play('2027-01-05', 11), '2027-01-15'), 'today 10');
expect('two days after', life(play('2027-01-05', 11), '2027-01-16'), 'none');
expect('not used, one day missed', life(ten, '2027-01-16'), 'none');
expect('20 days', life(play('2027-01-05', 20), '2027-01-24') + ', ' + life(play('2027-01-05', 20), '2027-01-25'), 'tomorrow 20, today 20');
expect('a gap starts the count again', life([...play('2027-01-05', 9), ...play('2027-01-15', 9)], '2027-01-23'), 'none');
expect('10 days after a gap', life([...play('2027-01-05', 9), ...play('2027-01-15', 10)], '2027-01-24'), 'tomorrow 10');
expect('several games on one day are one day', life([...play('2027-01-05', 9), ...play('2027-01-05', 9, { game: 'hard' })], '2027-01-13'), 'none');
expect('days before the season do not count', life(play('2026-12-25', 17), '2027-01-10'), 'none');
expect('first reward of the first season', life(play('2026-12-25', 18), '2027-01-11') + ', ' + life(play('2026-12-25', 18), '2027-01-12'), 'tomorrow 10, today 10');
expect('40 days', life(play('2027-01-02', 40), '2027-02-11'), 'today 40');
expect('earned on day 49, used on day 50', life(play('2027-02-10', 10), '2027-02-19') + ', ' + life(play('2027-02-10', 10), '2027-02-20'), 'tomorrow 10, today 10');
expect('earned on day 50: nothing', life(play('2027-01-02', 50), '2027-02-20') + ', ' + life(play('2027-01-02', 50), '2027-02-21'), 'none, none');
expect('the next season counts from zero', life(play('2027-01-02', 60), '2027-03-02') + ', ' + life(play('2027-01-02', 60), '2027-03-03'), 'tomorrow 10, today 10');
expect('outside the seasons', life(play('2027-12-18', 12), '2027-12-28'), 'none');
expect('over 29 February', life(play('2028-02-21', 10), '2028-03-01') + ', ' + life(play('2028-02-21', 10), '2028-03-02'), 'tomorrow 10, today 10');

// ---- progress towards the next extra life, on the Me page ----
const prog = (n, day, from = '2027-01-02') => { const x = lifeProgress(play(from, n), day); return x ? `${x.n}${x.when ? ' ' + x.when : ''}` : 'hidden'; };
expect('day 1, nothing played', prog(0, '2027-01-02'), '0');
expect('day 1, played', prog(1, '2027-01-02'), '1');
expect('6 days, today solved', prog(6, '2027-01-07'), '6');
expect('6 days, today not solved yet', prog(6, '2027-01-08'), '6');
expect('one day missed', prog(6, '2027-01-09'), '0');
expect('9 days, then the 10th', prog(9, '2027-01-11') + ', ' + prog(10, '2027-01-11'), '9, 10 tomorrow');
expect('the day it can be used, before and after a solve', prog(10, '2027-01-12') + ', ' + prog(11, '2027-01-12'), '10 today, 10 today');
expect('the day after that', prog(11, '2027-01-13') + ', ' + prog(12, '2027-01-13'), '1, 2');
expect('starting on day 40 is still in time', prog(0, '2027-02-10') + ', ' + prog(1, '2027-02-10', '2027-02-10'), '0, 1');
expect('starting on day 41 is too late', prog(0, '2027-02-11') + ', ' + prog(1, '2027-02-11', '2027-02-11'), 'hidden, hidden');
expect('last chance on day 49, missed', prog(9, '2027-02-19', '2027-02-10') + ', ' + prog(8, '2027-02-19', '2027-02-10'), '9, hidden');
expect('played every day to day 49 and 50', prog(49, '2027-02-19') + ', ' + prog(50, '2027-02-20'), 'hidden, hidden');
expect('the last reward, days 40, 41 and 42', [prog(40, '2027-02-10'), prog(40, '2027-02-11'), prog(41, '2027-02-12')].join(), '10 tomorrow,10 today,hidden');
expect('no season', prog(5, '2027-12-20', '2027-12-16'), 'hidden');

for (const s of SEASONS) ANIMALS.forEach((a, i) => { const svg = costume(s, i); expect(`${s} costume for ${a.n}`, /<path/.test(svg) && !/undefined|NaN/.test(svg), true); });

console.log(`${checks} season checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
