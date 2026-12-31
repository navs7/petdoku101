// What both games share for weeks, months, seasons and years: the More menu and period bar on Ranks, and the
// champions podium on Home.
import { pet } from './pets.js';
import { ls } from './backend.js';
import { PERIODS, periodOf, before, after, justEnded } from './periods.js';
import { $, $$, esc, ico, I, banners, bindBanners } from './ui.js';

// ---- totals ----
// A list costs one read per player, so it is kept for five minutes; sending a result clears it. The promise is
// kept, so a second ask while the first is still loading waits for the same answer.
const kept = new Map();
export const forgetTotals = () => kept.clear();
export function totals(be, p, only) {
  const key = `${p.from}|${p.to}|${only || ''}`, had = kept.get(key);
  if (had && Date.now() - had.at < 3e5) return had.list;
  const list = be.totals(p.from, p.to, only), now = { at: Date.now(), list };
  kept.set(key, now);
  list.catch(() => { if (kept.get(key) === now) kept.delete(key); }); // a failed one is asked again
  return list;
}

// ---- Ranks ----
const MORE = { ...PERIODS, all: 'All-time' };
export const isSum = (tab) => tab in MORE;
const moreText = (tab) => `${MORE[tab] || 'More'}${ico('<path d="M6 9l6 6 6-6"/>')}`;
// The filter row: one chip per game, then More with the lists that add up points.
export const filters = (games, tab) => `<div class="filtbox"><div class="filt" role="group" aria-label="Leaderboard">${games.map(([k, l]) => `<button type="button" class="${k}" data-f="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}<button type="button" class="morebtn" aria-expanded="false" aria-controls="more" aria-pressed="${isSum(tab)}">${moreText(tab)}</button></div>
  <div class="moremenu" id="more" hidden>${Object.entries(MORE).map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div></div>`;
export function bindFilters(el, pick) {
  const btn = $('.morebtn', el), menu = $('#more', el);
  const show = (on) => { menu.hidden = !on; btn.setAttribute('aria-expanded', on); };
  el.addEventListener('click', (e) => {
    if (e.target.closest('.morebtn')) return show(menu.hidden);
    show(false); // any other tap closes the menu
    const f = e.target.closest('[data-f]'); if (!f) return;
    const k = f.dataset.f;
    $$('[data-f]', el).forEach((b) => b.setAttribute('aria-pressed', b === f));
    btn.setAttribute('aria-pressed', isSum(k)); btn.innerHTML = moreText(k);
    if (menu.contains(f)) btn.focus();
    pick(k);
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { show(false); btn.focus(); } });
}
// The period's name with arrows to the one before and after. `min`: the first day with results.
export function periodBar(p, min, today) {
  if (!p) return '<p class="sub">Season 1 starts on 2 January 2027.</p>';
  return `<div class="datebar"><button type="button" class="iconbtn" data-dp="-1" aria-label="Previous" ${p.from <= min || !before(p) ? 'disabled' : ''}>${ico(I.back)}</button>
    <div><b>${p.name}</b><small>${p.dates}</small></div>
    <button type="button" class="iconbtn" data-dp="1" aria-label="Next" ${after(p).from > today ? 'disabled' : ''}>${ico(I.fwd)}</button></div>`;
}
export const step = (p, dir) => (dir < 0 ? before(p) : after(p)).from;

// ---- Home ----
// Fills `box` with a podium for each year, season and month that ended in the last three days, until the player closes it.
// `id` names the game in storage, `games` are its [key, name] pairs, `min` is its first day with results.
// recap(p): opens the player's own recap of season p, or null when there is none.
export function champions(box, { be, today, me, id, games, min, recap }) {
  const seen = `purr:champs:${id}`, closed = ls.get(seen, []);
  // The top three are kept for the day, so Home does not add them up again on every visit.
  const store = `purr:champs:${id}:top`, saved = ls.get(store), tops = saved?.name === today ? saved.tops : {};
  const get = async (p, k) => {
    const top = tops[p.kind] ||= {};
    if (!top[k]) { top[k] = (await totals(be, p, k)).slice(0, 3).map(({ uid, username, avatar, points }) => ({ uid, username, avatar, points })); if (top[k].length) ls.set(store, { name: today, tops }); }
    return top[k];
  };
  const html = (p) => {
    const title = `${p.theme ? p.theme.name : p.name.replace(/ \d+$/, '')} champions`;
    return `<section class="champs ${p.kind}" ${p.theme ? `style="--sc:${p.theme.colour}"` : ''} aria-label="${title}">
    <button type="button" class="chx" aria-label="Close">${ico('<path d="M6 6l12 12M18 6L6 18"/>')}</button>
    <h2>${title}</h2><p>${p.theme ? `Season ${p.n}, ${p.dates}` : `Most points in the ${p.kind}`}</p>
    <div class="filt" role="group" aria-label="Level">${games.map(([k, l]) => `<button type="button" data-ch="${k}">${l}</button>`).join('')}</div>
    <div class="podium" aria-live="polite"></div>${p.theme && recap?.(p) ? '<button type="button" class="ownrecap">See your season</button>' : ''}</section>`;
  };
  // Makes one card work. Returns what loads it: that costs reads, so in a row it waits until the card is in view.
  const bind = (el, p, drop) => {
    const pod = $('.podium', el);
    let shown;
    const draw = async (k) => {
      shown = k;
      $$('[data-ch]', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.ch === k));
      if (!tops[p.kind]?.[k]) pod.innerHTML = '';
      const list = await get(p, k).catch((e) => { console.warn('Champions not loaded', e); return null; });
      if (shown !== k) return;
      pod.innerHTML = !list ? '<p>Could not load the champions.</p>' : !list.length ? '<p>No one finished this one.</p>'
        : [0, 1, 2].map((i) => { const u = list[i]; return u ? `<div class="pl p${i + 1}" style="order:${[2, 1, 3][i]}">${pet(u.avatar)}<b class="${u.uid === me ? 'me' : ''}">@${esc(u.username)}</b><small>${u.points.toLocaleString()} pts</small><i>${i + 1}</i></div>` : `<div style="order:${[2, 1, 3][i]}"></div>`; }).join('');
    };
    $('.ownrecap', el)?.addEventListener('click', () => recap(p)());
    $('.chx', el).addEventListener('click', () => { ls.set(seen, [...ls.get(seen, []), p.kind + p.from].slice(-6)); drop(); });
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-ch]'); if (b) draw(b.dataset.ch); });
    // Start with the first level someone finished; nothing to show, or no connection: no card.
    return async () => {
      try {
        for (const [k] of games) if ((await get(p, k)).length) { if (!shown) await draw(k); return; }
      } catch (e) { console.warn('Champions not loaded', e); }
      if (!shown) drop();
    };
  };
  const show = (list) => {
    box.innerHTML = banners(list.map(html), 'Champions'); bindBanners(box);
    const cards = $$('.champs', box), start = cards.map((el, i) => bind(el, list[i], () => show(list.filter((p) => p !== list[i]))));
    if (cards.length < 2) { start[0]?.(); return; }
    const view = new IntersectionObserver((seenNow) => seenNow.forEach((x) => { if (x.isIntersecting) { view.unobserve(x.target); start[cards.indexOf(x.target)](); } }), { root: $('.caro', box), threshold: .3 });
    cards.forEach((el) => view.observe(el));
  };
  show(justEnded(today).filter((p) => p.to >= min && !closed.includes(p.kind + p.from)));
}
