// Builds every Petdoku Mystery board into public/mystery.json (run: npm run build:mystery): 365 per level,
// keyed by puzzle number like puzzles.json. Boards that have been played must never change: a new generator
// needs a new seed version and a start date. Clues are stored as data, so their wording can change freely.
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { generateMystery, LEVELS } from './mystery-gen.js';
import { pack } from '../public/js/mystery-rules.js';

if (!isMainThread) {
  for (const { level, k } of workerData) parentPort.postMessage({ level, k, e: pack(generateMystery(level, `mystery-v1-${level}-${k}`)) });
} else {
  const jobs = Object.keys(LEVELS).flatMap((level) => Array.from({ length: 365 }, (_, i) => ({ level, k: i + 1 })));
  const W = Math.max(1, Math.min(cpus().length - 1, 12)), out = { v: 1 }, t0 = Date.now();
  await Promise.all(Array.from({ length: W }, (_, w) => new Promise((ok, no) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % W === w) });
    worker.on('message', ({ level, k, e }) => { (out[level] ||= [])[k - 1] = e; });
    worker.on('error', no); worker.on('exit', ok);
  })));
  for (const level of Object.keys(LEVELS)) if (out[level]?.filter(Boolean).length !== 365) throw new Error('incomplete level ' + level);
  writeFileSync(new URL('../public/mystery.json', import.meta.url), JSON.stringify(out));
  console.log(`wrote public/mystery.json in ${Math.round((Date.now() - t0) / 1000)}s`);
}
