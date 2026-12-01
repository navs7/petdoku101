// The look of the app by the player's local date. Normal days get a quiet falling background; two seasons,
// repeated every year, replace it:
//   Christmas  15 to 27 December
//   New Year   28 December to 5 January
// A season changes colours (app.css, `data-season` on <html>), puts accessories on the pets (inside their
// SVG symbols, so every pet in the app wears them) and swaps the decoration layer. celebrate is the shower
// on a solved board, all year. Only applySeason and celebrate use the DOM, so scripts can import this file.
import { dressPets } from './pets.js';

export const SEASONS = ['christmas', 'newyear'];

export function seasonFor(dateKey) {
  const md = dateKey.slice(5); // "MM-DD"
  if (md >= '12-15' && md <= '12-27') return 'christmas';
  if (md >= '12-28' || md <= '01-05') return 'newyear';
  return null;
}

export function greeting(season, dateKey) {
  if (season === 'christmas') return 'Merry Christmas';
  if (season !== 'newyear') return '';
  const year = +dateKey.slice(0, 4);
  return `Happy New Year ${+dateKey.slice(5, 7) > 6 ? year + 1 : year}`; // in December it is the coming year
}

// ---- pet accessories ----
// Per animal (same order as ANIMALS): hat position [x, y of its base, tilt, size] and the neck line.
// Everything must stay inside the symbol's 64×64 box, and clear of the eyes and mouth.
const FIT = [
  { hat: [31, 19, -8, .95], neck: 50 },  // cat
  { hat: [31, 18, -8, .95], neck: 51 },  // dog
  { hat: [32, 25, -8, .85], neck: 51 },  // rabbit (between the ears)
  { hat: [31, 19, -8, .95], neck: 50 },  // fox
  { hat: [31, 18, -8, .92], neck: 51 },  // panda
  { hat: [31, 20, -8, .92], neck: 51 },  // bear
  { hat: [31, 19, -8, .95], neck: 51 },  // pig
  { hat: [31, 23, -8, .85], neck: 51 },  // mouse
  { hat: [42, 20, 14, .75], neck: 51 },  // frog (perched on one eye)
];
const LINE = 'stroke="#2B2118" stroke-width="1.6" stroke-linejoin="round"';
const PARTY = ['#6B3FC4', '#0F8F7E', '#C92A62'];

const hatAt = ([x, y, tilt, size], shapes) => `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${size})">${shapes}</g>`;
const santa = (f) => hatAt(f.hat, `<path d="M-12 0C-11-10-3-18 6-16C12-15 15-10 16-4L10-6C9-4 11-2 12 0Z" fill="#D3283A" ${LINE}/><rect x="-14" y="-3" width="28" height="6.5" rx="3.2" fill="#fff" ${LINE}/><circle cx="15" cy="-4" r="3.8" fill="#fff" ${LINE}/>`);
const scarf = ({ neck: y }) => `<path d="M40 ${y + 6}L46 ${y + 4}L49 ${y + 11}L43 ${y + 12}Z" fill="#23693F" ${LINE}/><path d="M15 ${y}Q32 ${y + 9} 49 ${y}L48 ${y + 5}Q32 ${y + 14} 16 ${y + 5}Z" fill="#2F8A52" ${LINE}/>`;
const party = (f, i) => hatAt(f.hat, `<path d="M-10 0L0-15L10 0Z" fill="${PARTY[i % PARTY.length]}" ${LINE}/><path d="M-5.4-6L3.8-8.8M-8.2-2L7.2-4" stroke="#F6C945" stroke-width="2.4" fill="none"/><circle cx="0" cy="-15" r="3.1" fill="#F6C945" ${LINE}/>`);
const bow = ({ neck }) => { const y = neck + 6; return `<path d="M32 ${y}L22 ${y - 5}V${y + 5}ZM32 ${y}L42 ${y - 5}V${y + 5}Z" fill="#F6C945" ${LINE}/><circle cx="32" cy="${y}" r="2.8" fill="#E0A81E" ${LINE}/>`; };

export function costume(season, i) {
  const f = FIT[i];
  return season === 'christmas' ? scarf(f) + santa(f) : bow(f) + party(f, i);
}

// ---- decoration layer ----
const FESTIVE = ['#E8394B', '#F6C945', '#3FAE6A', '#4C8DE0'];
const CONFETTI = ['#8F66E8', '#F6C945', '#E0527E', '#22B3A0'];
const STARS = ['#F6C945', '#E8693A', '#5E9A6E', '#4C8DE0'];
const many = (n, make) => Array.from({ length: n }, (_, k) => make(k)).join('');
// A falling piece: spread across the width, each with its own speed, drift and head start.
const piece = (k, n, extra = '', shape = '') => `<i style="--x:${Math.round((k + .5) * 100 / n)}%;--s:${5 + (k * 3) % 5}px;--t:${9 + (k * 7) % 8}s;--w:-${(k * 53) % 90 / 10}s;--dx:${((k * 37) % 60) - 30}px;${extra}">${shape}</i>`;
// normal days: paw prints and stars in the theme colours
const PLAIN = ['var(--accent)', 'var(--gold)', 'var(--sage)'];
const PAW = '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16.5" rx="6" ry="5"/><circle cx="4.5" cy="10.5" r="2.6"/><circle cx="9" cy="5.5" r="2.6"/><circle cx="15" cy="5.5" r="2.6"/><circle cx="19.5" cy="10.5" r="2.6"/></svg>';
const STAR = '<svg viewBox="0 0 20 20"><path d="M10 1l2.65 5.9 6.45.7-4.8 4.35 1.3 6.35L10 15.1l-5.6 3.2 1.3-6.35-4.8-4.35 6.45-.7Z"/></svg>';
const DECOR = {
  plain: () => many(10, (k) => piece(k, 10, `--c:${PLAIN[k % 3]}`, k % 2 ? STAR : PAW)),
  christmas: () => `<div class="lights">${many(14, (k) => `<u style="--c:${FESTIVE[k % 4]};--w:-${(k % 5) * .35}s"></u>`)}</div>${many(14, (k) => piece(k, 14))}`,
  newyear: () => many(12, (k) => piece(k, 12, `--c:${CONFETTI[k % 4]}`))
    + [[14, 12, 0], [78, 8, 1.2], [62, 30, 2.3]].map(([x, y, w], k) => `<b style="left:${x}%;top:${y}%;--w:${w}s;color:${CONFETTI[k]}"></b>`).join(''),
};

let current, plainThemeColor = null; // current: undefined until the first call, null on normal days
export const activeSeason = () => current || null;

// Switches the page to `season` (null = normal look). Does nothing if it is already showing.
export function applySeason(season) {
  if (!SEASONS.includes(season)) season = null;
  if (season === current) return false;
  current = season;
  const root = document.documentElement, meta = document.querySelector('meta[name="theme-color"]');
  plainThemeColor ??= meta?.content;
  if (season) root.dataset.season = season; else delete root.dataset.season;
  dressPets(season ? (i) => costume(season, i) : null);
  document.querySelector('.fx')?.remove();
  const decor = season || 'plain';
  document.body.insertAdjacentHTML('beforeend', `<div class="fx ${decor}" aria-hidden="true">${DECOR[decor]()}</div>`);
  if (meta) meta.content = season ? getComputedStyle(root).getPropertyValue('--paper').trim() : plainThemeColor;
  return true;
}

// A short shower over a solved board, then removes itself: stars normally, snow or confetti in season.
export function celebrate() {
  const style = current || 'plain';
  const colours = style === 'christmas' ? ['#fff', '#fff', '#E8394B', '#3FAE6A'] : style === 'newyear' ? CONFETTI : STARS;
  const el = document.createElement('div');
  el.className = `burst ${style}`; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = many(36, (k) => `<i style="--c:${colours[k % 4]};--dx:${Math.round(Math.cos(k * 2.4) * (50 + (k * 29) % 130))}px;--dy:${Math.round(Math.sin(k * 2.4) * (50 + (k * 17) % 130)) - 50}px;--w:${200 + (k % 6) * 45}ms"></i>`);
  document.body.append(el);
  setTimeout(() => el.remove(), 2200);
}
