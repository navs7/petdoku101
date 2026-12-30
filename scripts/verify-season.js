// Checks the season calendar, the leaderboard periods and that every pet has an accessory for each season.
import { seasonFor, greeting, costume, SEASONS } from '../public/js/season.js';
import { THEMES, seasonOn, periodOf, before, after, justEnded } from '../public/js/periods.js';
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
  ['2026-12-31', ''], ['2027-01-01', 'month 2026-12-01'], ['2027-01-03', 'month 2026-12-01'], ['2027-01-04', ''], ['2027-02-20', ''], ['2027-02-21', 'season 2027-01-02'],
  ['2027-02-23', 'season 2027-01-02'], ['2027-02-24', ''], ['2027-06-01', 'season 2027-04-12, month 2027-05-01'], ['2027-12-18', 'season 2027-10-29'], ['2027-12-21', ''], ['2028-01-02', 'month 2027-12-01'],
]) expect(`champions on ${day}`, justEnded(day).map((p) => `${p.kind} ${p.from}`).join(', '), want);

// ---- each query of `totals` in backend.js needs its own index, which the emulator does not check ----
const { indexes } = JSON.parse(readFileSync(new URL('../firestore.indexes.json', import.meta.url)));
const have = indexes.map((x) => [x.collectionGroup, ...x.fields.map((f) => f.fieldPath)].join(' '));
for (const want of ['entries uid date score', 'entries uid diff date score', 'entries uid mode date score', 'solves uid date score', 'solves uid diff date score']) expect(`index ${want}`, have.includes(want), true);

expect('greeting in December', greeting('newyear', '2026-12-28'), 'Happy New Year 2027');
expect('greeting in January', greeting('newyear', '2027-01-01'), 'Happy New Year 2027');
expect('Christmas greeting', greeting('christmas', '2026-12-20'), 'Merry Christmas');
expect('season greeting', greeting('blossom', '2027-03-01'), 'Season 2: Blossom');
expect('no greeting', greeting(null, '2027-02-01'), '');

for (const s of SEASONS) ANIMALS.forEach((a, i) => { const svg = costume(s, i); expect(`${s} costume for ${a.n}`, /<path/.test(svg) && !/undefined|NaN/.test(svg), true); });

console.log(`${checks} season checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
