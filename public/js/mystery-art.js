// Furniture and floors for Petdoku Mystery, drawn as SVG in a 64×64 square. Tables and rugs reach the edge
// of their square where the next one in the same room holds the same thing, so two read as one long piece.
const INK = '#2B2118', S = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
const slab = ([l, r, u, d], m, fill, w = 2.4) => {
  const x = l ? -4 : m, y = u ? -4 : m, x2 = r ? 68 : 64 - m, y2 = d ? 68 : 64 - m;
  return `<rect x="${x}" y="${y}" width="${x2 - x}" height="${y2 - y}" rx="6" fill="${fill}" stroke="${INK}" stroke-width="${w}"/>`;
};
const DRAW = {
  T: (j) => `${slab(j, 7, '#A9713F')}${slab(j, 13, '#C58B54', 0)}<path d="M22 27h18M26 38h14" stroke="#8D5B3E" stroke-width="2" stroke-linecap="round"/>`,
  S: () => `<rect x="9" y="6" width="46" height="52" rx="3" fill="#7A5336" ${S}/><path d="M12 24h40M12 41h40" ${S}/>
    <path d="M16 23V11M21 23V10M26 23V13M41 23V11M46 23V13" stroke="#E0645C" stroke-width="4"/><path d="M31 23V11M36 23l3-11" stroke="#F2C14E" stroke-width="4"/>
    <path d="M17 40V29M22 40V27M37 40V28M42 40V30" stroke="#5B9BE0" stroke-width="4"/><rect x="26" y="32" width="7" height="8" fill="#7DBE5A"/><path d="M18 57V46M23 57V47M28 57V45M44 57V46" stroke="#BFA2DB" stroke-width="4"/>`,
  P: () => `<path d="M32 40C14 38 10 24 12 14c12 1 20 10 20 26ZM32 40c18-2 22-16 20-26-12 1-20 10-20 26Z" fill="#6FAE62" ${S}/><path d="M32 40C23 26 26 10 32 5c6 5 9 21 0 35Z" fill="#8CC97C" ${S}/><path d="M19 39h26l-4 20H23Z" fill="#D9793F" ${S}/><path d="M17 38h30v6H17Z" fill="#E8955D" ${S}/>`,
  B: () => `<path d="M8 22h48v34H8Z" fill="#D3A467" ${S}/><path d="M8 22l7-13h34l7 13Z" fill="#E6BF87" ${S}/><path d="M28 9h8v24h-8Z" fill="#F4DEB4" ${S}/>`,
  R: (j) => `${slab(j, 6, '#D9707C')}${slab(j, 12, '#F3B6A6', 1.6)}<path d="M32 23l9 9-9 9-9-9Z" fill="#D9707C"/>`,
  C: () => `<path d="M12 14q20-7 40 0 6 18 0 36-20 7-40 0-6-18 0-36Z" fill="#6D9BD1" ${S}/><path d="M18 20q14-4 28 0 3 12 0 24-14 4-28 0-3-12 0-24Z" fill="#8FB6E2"/><circle cx="32" cy="32" r="3" fill="${INK}"/>`,
  K: () => `<ellipse cx="32" cy="36" rx="25" ry="20" fill="#C99A4B" ${S}/><path d="M9 42q23 12 46 0M12 49q20 9 40 0" fill="none" stroke="#8D6426" stroke-width="2.4"/><ellipse cx="32" cy="32" rx="19" ry="13" fill="#FBF3E6" ${S}/>`,
};
const same = (p, i, j) => j != null && p.obj[j] === p.obj[i] && p.rooms[j] === p.rooms[i];
export function furniture(p, i) {
  const o = p.obj[i], c = i % p.n, n = p.n; if (!DRAW[o]) return '';
  const join = [same(p, i, c > 0 ? i - 1 : null), same(p, i, c < n - 1 ? i + 1 : null), same(p, i, i >= n ? i - n : null), same(p, i, i < n * (n - 1) ? i + n : null)];
  return `<svg class="furn" viewBox="0 0 64 64" preserveAspectRatio="none" aria-hidden="true">${DRAW[o](join)}</svg>`;
}
export const pieceArt = (o) => `<svg class="furn" viewBox="0 0 64 64" aria-hidden="true">${DRAW[o]([])}</svg>`;

// Floor colour and pattern by ROOMS index. Always light, in both themes, so every pet stays readable.
export const FLOORS = [['#F7E2AE', 'check'], ['#EBCFAE', 'plank'], ['#DAD2EA', 'plank'], ['#BEE0AE', 'grass'], ['#F6CBD2', 'check'], ['#BFDEED', 'check'], ['#D9C3A6', 'plank'], ['#FCE897', 'plank'], ['#CBE5D3', 'check'], ['#C6CEEE', 'plank']];
// Where a room's name goes: a free square with another square of the room to its right, if there is one.
export function labelCell(p, k) {
  const cells = p.rooms.flatMap((r, i) => (r === k ? [i] : [])), run = (i) => i % p.n < p.n - 1 && p.rooms[i + 1] === k;
  const cost = (i) => (run(i) ? 0 : 4) + (p.obj[i] === '.' ? 0 : 1) + (run(i) && p.obj[i + 1] !== '.' ? 1 : 0);
  return cells.reduce((b, i) => (cost(i) < cost(b) ? i : b));
}
