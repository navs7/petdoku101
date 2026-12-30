// Seasonal looks, chosen by the player's local date and repeated every year:
//   seven 50-day seasons from 2 January (THEMES in periods.js), then
//   Christmas  15 to 27 December, or from the day after the last season if that is later
//   New Year   28 December to 1 January
// A season changes colours (app.css, `data-season` on <html>), puts accessories on the pets (inside their
// SVG symbols, so every pet in the app wears them) and adds one decoration layer. celebrate
// is the shower on a solved board. Only applySeason and
// celebrate use the DOM, so scripts can import this file.
import { dressPets } from './pets.js';
import { THEMES, seasonOn, seasonDay } from './periods.js';

export const SEASONS = ['christmas', 'newyear', ...THEMES.map((t) => t.id)];

export function seasonFor(dateKey) {
  const on = seasonOn(dateKey), md = dateKey.slice(5); // "MM-DD"
  if (on) return on.theme.id;
  if (md >= '12-15' && md <= '12-27') return 'christmas';
  if (md >= '12-28' || md === '01-01') return 'newyear';
  return null;
}

export function greeting(season, dateKey) {
  if (season === 'christmas') return 'Merry Christmas';
  const n = THEMES.findIndex((t) => t.id === season);
  if (n >= 0) { // a season previewed out of its time has no days left to show
    const on = seasonOn(dateKey);
    return `Season ${n + 1}: ${THEMES[n].name}${on?.theme.id === season ? ', ' + seasonDay(on, dateKey).left : ''}`;
  }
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
const scarf = ({ neck: y }, dark = '#23693F', light = '#2F8A52') => `<path d="M40 ${y + 6}L46 ${y + 4}L49 ${y + 11}L43 ${y + 12}Z" fill="${dark}" ${LINE}/><path d="M15 ${y}Q32 ${y + 9} 49 ${y}L48 ${y + 5}Q32 ${y + 14} 16 ${y + 5}Z" fill="${light}" ${LINE}/>`;
const party = (f, i) => hatAt(f.hat, `<path d="M-10 0L0-15L10 0Z" fill="${PARTY[i % PARTY.length]}" ${LINE}/><path d="M-5.4-6L3.8-8.8M-8.2-2L7.2-4" stroke="#F6C945" stroke-width="2.4" fill="none"/><circle cx="0" cy="-15" r="3.1" fill="#F6C945" ${LINE}/>`);
const bow = ({ neck }, light = '#F6C945', dark = '#E0A81E') => { const y = neck + 6; return `<path d="M32 ${y}L22 ${y - 5}V${y + 5}ZM32 ${y}L42 ${y - 5}V${y + 5}Z" fill="${light}" ${LINE}/><circle cx="32" cy="${y}" r="2.8" fill="${dark}" ${LINE}/>`; };
const leaf = (turn, fill, at = '0 0') => `<path transform="translate(${at}) rotate(${turn})" d="M0 0C-7-4-6-11 0-16C6-11 7-4 0 0Z" fill="${fill}" ${LINE}/>`;
const petals = (fill, turns = [0, 72, 144, 216, 288]) => turns.map((a) => `<path transform="translate(0 -5) rotate(${a})" d="M0 0C-5-2-5-8 0-9C5-8 5-2 0 0Z" fill="${fill}" ${LINE}/>`).join('');

const COSTUMES = {
  christmas: (f) => scarf(f) + santa(f),
  newyear: (f, i) => bow(f) + party(f, i),
  // woolly hat, blossom, mango, rain hat, leaves, straw hat, oil lamp
  frost: (f) => scarf(f, '#1B5688', '#3B8FD0') + hatAt(f.hat, `<path d="M-11 0C-11-17 11-17 11 0Z" fill="#3B8FD0" ${LINE}/><rect x="-13" y="-3" width="26" height="6.5" rx="3.2" fill="#E9F4FC" ${LINE}/><circle cx="0" cy="-13" r="3.6" fill="#E9F4FC" ${LINE}/>`),
  blossom: (f) => bow(f, '#F2A0BE', '#C94F80') + hatAt(f.hat, `${petals('#F7B3CB')}<circle cx="0" cy="-5" r="2.6" fill="#F6C945" ${LINE}/>`),
  mango: (f) => bow(f, '#F39A2B', '#C25A00') + hatAt(f.hat, `${leaf(62, '#5E9A3A', '1 -13')}<path d="M-9-4C-10-12-2-16 4-13C11-10 10-1 3 1C-3 3-8 1-9-4Z" fill="#FFB62E" ${LINE}/>`),
  monsoon: (f) => scarf(f, '#0A5255', '#1F9196') + hatAt(f.hat, `<path d="M-9-2C-9-16 9-16 9-2Z" fill="#F6C945" ${LINE}/><path d="M-15 2C-10-4 10-4 15 2C8 4-8 4-15 2Z" fill="#E5B02A" ${LINE}/>`),
  jungle: (f) => bow(f, '#7DB544', '#4A7A1E') + hatAt(f.hat, leaf(-48, '#5E9A3A') + leaf(48, '#5E9A3A') + leaf(0, '#8CC152')),
  harvest: (f) => scarf(f, '#7A3514', '#C4622F') + hatAt(f.hat, `<path d="M-8-2C-8-14 8-14 8-2Z" fill="#E8C06A" ${LINE}/><path d="M-8-5H8V-2H-8Z" fill="#A64B1F"/><path d="M-15 1C-9-4 9-4 15 1C8 4-8 4-15 1Z" fill="#E8C06A" ${LINE}/>`),
  lanterns: (f) => bow(f, '#F6A93A', '#7A3FB5') + hatAt(f.hat, `<path d="M0-17C5-12 4-6 0-6C-4-6-5-12 0-17Z" fill="#FFC53D" ${LINE}/><path d="M-11-6H11C10 1 5 3 0 3C-5 3-10 1-11-6Z" fill="#C4562B" ${LINE}/>`),
};
export const costume = (season, i) => COSTUMES[season](FIT[i], i);

// ---- decoration layer ----
const FESTIVE = ['#E8394B', '#F6C945', '#3FAE6A', '#4C8DE0'];
const CONFETTI = ['#8F66E8', '#F6C945', '#E0527E', '#22B3A0'];
const STARS = ['#F6C945', '#E8693A', '#5E9A6E', '#4C8DE0'];
const many = (n, make) => Array.from({ length: n }, (_, k) => make(k)).join('');
// A falling piece: spread across the width, each with its own speed, drift and head start.
const piece = (k, n, extra = '') => `<i style="--x:${Math.round((k + .5) * 100 / n)}%;--s:${5 + (k * 3) % 5}px;--t:${9 + (k * 7) % 8}s;--w:-${(k * 53) % 90 / 10}s;--dx:${((k * 37) % 60) - 30}px;${extra}"></i>`;
// What falls (or, for the lanterns, rises) in each season; its shape is in app.css. Also the colours of the solve shower.
const BITS = {
  frost: ['#8DB9DA', '#B9D6EC', '#6FA5D2', '#DCEBF7'], blossom: ['#F2A0BE', '#F7C3D5', '#E47FA6', '#F9D9E4'], mango: ['#F6B02E', '#F39A2B', '#7DB544', '#FFD36B'],
  monsoon: ['#5FA9C4', '#7FBFD3', '#4793B0', '#9CCFDF'], jungle: ['#7DB544', '#5E9A3A', '#A3CC6A', '#4A7A1E'], harvest: ['#D9772F', '#E8B04A', '#B5522A', '#C99A3B'], lanterns: ['#F6A93A', '#F07F3C', '#FFC53D', '#D9568B'],
};
const DECOR = {
  christmas: () => `<div class="lights">${many(14, (k) => `<u style="--c:${FESTIVE[k % 4]};--w:-${(k % 5) * .35}s"></u>`)}</div>${many(14, (k) => piece(k, 14))}`,
  newyear: () => many(12, (k) => piece(k, 12, `--c:${CONFETTI[k % 4]}`))
    + [[14, 12, 0], [78, 8, 1.2], [62, 30, 2.3]].map(([x, y, w], k) => `<b style="left:${x}%;top:${y}%;--w:${w}s;color:${CONFETTI[k]}"></b>`).join(''),
  ...Object.fromEntries(Object.entries(BITS).map(([id, c]) => [id, () => many(9, (k) => piece(k, 9, `--c:${c[k % 4]}`))])),
};

let current = null, plainThemeColor = null;
export const activeSeason = () => current;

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
  if (season) document.body.insertAdjacentHTML('beforeend', `<div class="fx ${season}" aria-hidden="true">${DECOR[season]()}</div>`);
  if (meta) meta.content = season ? getComputedStyle(root).getPropertyValue('--paper').trim() : plainThemeColor;
  return true;
}

// A short shower over a solved board, then removes itself: stars normally, snow or confetti in season.
export function celebrate() {
  const style = current || 'plain';
  const colours = style === 'christmas' ? ['#fff', '#fff', '#E8394B', '#3FAE6A'] : style === 'newyear' ? CONFETTI : BITS[style] || STARS;
  const el = document.createElement('div');
  el.className = `burst ${style}`; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = many(36, (k) => `<i style="--c:${colours[k % 4]};--dx:${Math.round(Math.cos(k * 2.4) * (50 + (k * 29) % 130))}px;--dy:${Math.round(Math.sin(k * 2.4) * (50 + (k * 17) % 130)) - 50}px;--w:${200 + (k % 6) * 45}ms"></i>`);
  document.body.append(el);
  setTimeout(() => el.remove(), 2200);
}
