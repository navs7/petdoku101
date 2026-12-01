// Checks the seasonal theme calendar and that every pet has an accessory for each season.
import { seasonFor, greeting, costume, SEASONS } from '../public/js/season.js';
import { ANIMALS } from '../public/js/pets.js';

let checks = 0, bad = 0;
const expect = (label, got, want) => { checks++; if (got !== want) { bad++; console.error(`FAIL ${label}: got ${got}, want ${want}`); } };

for (const [date, want] of [
  ['2026-11-30', null], ['2026-12-14', null], ['2026-12-15', 'christmas'], ['2026-12-25', 'christmas'], ['2026-12-27', 'christmas'],
  ['2026-12-28', 'newyear'], ['2026-12-31', 'newyear'], ['2027-01-01', 'newyear'], ['2027-01-05', 'newyear'], ['2027-01-06', null],
  ['2027-06-15', null], ['2027-12-15', 'christmas'], ['2028-01-02', 'newyear'],
]) expect(date, seasonFor(date), want);

// every day of a year lands in exactly the expected number of themed days: 13 Christmas, 9 New Year
const count = { christmas: 0, newyear: 0 };
for (let d = new Date(Date.UTC(2027, 0, 1)); d.getUTCFullYear() === 2027; d.setUTCDate(d.getUTCDate() + 1)) { const s = seasonFor(d.toISOString().slice(0, 10)); if (s) count[s]++; }
expect('Christmas days', count.christmas, 13);
expect('New Year days', count.newyear, 9);

expect('greeting in December', greeting('newyear', '2026-12-28'), 'Happy New Year 2027');
expect('greeting in January', greeting('newyear', '2027-01-03'), 'Happy New Year 2027');
expect('Christmas greeting', greeting('christmas', '2026-12-20'), 'Merry Christmas');
expect('no greeting', greeting(null, '2027-02-01'), '');

for (const s of SEASONS) ANIMALS.forEach((a, i) => { const svg = costume(s, i); expect(`${s} costume for ${a.n}`, /<path/.test(svg) && !/undefined|NaN/.test(svg), true); });

console.log(`${checks} season checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
