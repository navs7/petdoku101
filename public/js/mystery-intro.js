// The story shown once, on a browser's first visit to /mystery. The scenes are one CSS timeline (mystery.css, "first visit"):
// this file only builds them, waits for the last animation, and opens the page with the colour surge.
import { pet, ANIMALS } from './pets.js';
import { $, app, addLayer, removeLayer, calm } from './ui.js';

const SURGE = ['#F6CF6B', '#DC8F78', '#A3283B', '#131D36'], LAG = 110, GROW = 950;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LINES = ['It was a quiet night. Every pet was asleep.', 'A full bowl of treats stood in the kitchen.', 'Then, in the dark, a crunch…', 'By morning, every treat was gone!', 'One of them did it. Can you work out who?'];

// `ready` settles when the page behind has loaded. Resolves when the page is uncovered; at once under prefers-reduced-motion.
export async function intro(ready) {
  if (calm()) return;
  const el = document.createElement('div'), thief = 1 + Math.floor(Math.random() * (ANIMALS.length - 1)), row = [1, 3, 5, 7, 8];
  const line = row.map((i) => pet(i)).join('');
  el.className = 'intro';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'The story');
  el.innerHTML = `<div class="dawn"></div><div class="stage" aria-hidden="true">
      <div class="s1"><div class="moon"></div><div class="home1">${[2, 4, 6, 7, null, 8].map((i, k) => `<i style="--k:${k}">${i == null ? '<b class="mbowl"></b>' : pet(i)}<em></em></i>`).join('')}</div><span class="zz">z</span><span class="zz">z</span></div>
      <div class="s2"><div class="pane"></div><div class="beam"></div><div class="floor"></div>
        <div class="owner">${pet(0)}<b>!</b></div>
        <div class="table"></div><div class="treats">${[0, 1, 2, 3, 4, 5].map((k) => `<i style="--k:${k};left:${(k % 3) * 31 + 2}%;top:${k < 3 ? 62 : 28}%"></i>`).join('')}</div><div class="bowl"></div>
        <div class="sneak"><div class="tiptoe">${pet(thief)}<s></s><s></s></div></div>
        <span class="crunch">crunch</span><span class="crunch">crunch</span></div>
      <div class="s3"><div class="suspects">${line}</div><div class="mag"><div class="lens"><div class="suspects">${line}</div><b>?</b></div></div></div>
    </div>
    <div class="tale">${LINES.map((t, k) => `<p style="--k:${k}">${t}</p>`).join('')}</div>
    <button type="button" class="iskip">Skip</button>`;
  document.body.append(el);
  app.inert = true;
  let skip;
  const skipped = new Promise((r) => { skip = () => r($('.iskip', el)); }), layer = addLayer(skip, 'intro');
  $('.iskip', el).addEventListener('click', skip);
  $('.iskip', el).focus({ preventScroll: true });
  const told = Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => $('.lens', el));
  const from = await Promise.race([told, skipped]);
  await Promise.race([ready, wait(6000)]); // a slow connection keeps the last scene up a little longer
  await surge(el, from.getBoundingClientRect());
  removeLayer(layer); app.inert = false; el.remove();
}

// Circles of colour grow out of `box`, each a moment after the one before; the last one is a hole that shows the page.
async function surge(el, box) {
  const x = box.left + box.width / 2, y = box.top + box.height / 2;
  const r = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
  const time = (k) => ({ duration: GROW, delay: k * LAG, easing: 'cubic-bezier(.6, 0, .3, 1)', fill: 'both' });
  SURGE.forEach((c, k) => {
    const w = document.createElement('i');
    w.className = 'wave'; w.style.cssText = `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;background:${c}`;
    el.append(w);
    w.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], time(k));
  });
  el.style.setProperty('--x', x + 'px'); el.style.setProperty('--y', y + 'px');
  el.classList.add('opening');
  await el.animate([{ '--hole': '0px' }, { '--hole': r + 'px' }], time(SURGE.length)).finished;
}
