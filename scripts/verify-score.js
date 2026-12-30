// The score breakdown must add up to what scoreFor recorded, also after `ms` is rounded for storage.
import { scoreFor, scoreParts, DIFFS } from '../public/js/puzzle.js';

let n = 0, failed = 0;
for (const mode of ['level', 'time']) for (const cfg of Object.values(DIFFS)) {
  for (const ms of [0, 749.6, 34200, 42000.4, 299999.7, 300000, 900000]) for (const mistakes of [0, 1, 2, 3]) for (const hints of [0, 1, 5, 20]) {
    const r = scoreFor(mode, cfg, { ms, mistakes, hints });
    const { lines, total } = scoreParts(mode, cfg, { ...r, ms: Math.round(ms), mistakes, hints });
    const sum = lines.reduce((t, [, v]) => t + v, 0);
    const bonus = mode === 'level' ? lines[1][1] : 0;
    n++;
    if (total !== (mode === 'level' ? r.score : r.adj) || Math.abs(sum - total) > (mode === 'level' ? 0 : 1) || bonus < 0 || bonus > 200) {
      failed++;
      console.log('FAIL', mode, cfg.key, { ms, mistakes, hints, sum, total, bonus });
    }
  }
}
console.log(`${n} score breakdown checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
