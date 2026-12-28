// Small product logos. Only a box that names a real product gets one: "Amazon SQS" does, "Node.js service" and "Kafka client" don't.
let all, names; const load = () => (all ??= import('/vendor/logos.js').then((m) => { names = new Map(Object.values(m.default).flatMap((l) => l.names.map((n) => [n, l]))); return true; }).catch(() => false));
const plain = new Set(['class', 'interface', 'function', 'boundary', 'start', 'end', 'state', 'person']);

/** "PostgreSQL 17, port 5432" and "Orders queue on Amazon SQS" name a product; anything with words left over does not. */
export function product(tech) {
  for (const part of String(tech ?? '').toLowerCase().split(/[,;+()]| on | in | via /)) {
    const s = part.replace(/\bv?\d+(\.\w+)*\b(?!\w)/g, (m) => (/route $/.test(part.slice(0, part.indexOf(m))) ? m : '')).replace(/\s+/g, ' ').trim();
    for (const x of [s, s.replace(/( (queue|topic|bucket|cluster|database|server|table|broker|function|fifo)s?)+$/, '')]) for (const y of [x, x.replace(/^(amazon|aws|apache) /, '')]) if (names.has(y)) return names.get(y);
  }
  return null;
}
/** The logo for each box or participant, by id. */
export async function logosFor(list) {
  const ask = list.filter((n) => n.tech && !plain.has(n.kind)); if (!ask.length || !(await load())) return new Map();
  return new Map(ask.map((n) => [n.id, product(n.tech)]).filter(([, l]) => l));
}
export const LOGO = 16;
/** Drawn as an image of its own, so its colours don't follow the theme and it stays inside a downloaded chart. */
export function logo(l, x, y) {
  const w = Math.min(LOGO, LOGO * l.w / l.h), h = Math.min(LOGO, LOGO * l.h / l.w);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${l.w}" height="${l.h}" viewBox="0 0 ${l.w} ${l.h}">${l.svg}</svg>`;
  return `<g class="logo">${l.dark ? `<rect class="chip" x="${x - 2}" y="${y - 2}" width="${LOGO + 4}" height="${LOGO + 4}" rx="3" fill="none"/>` : ''}<image x="${x + (LOGO - w) / 2}" y="${y + (LOGO - h) / 2}" width="${w}" height="${h}" href="data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}"/></g>`;
}
