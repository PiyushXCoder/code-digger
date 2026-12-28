import { NODE_KINDS, BLOCK_KINDS, LINES, MARKS, SOFT, wrap, measure, textLines, techLines, arrow, tag, cylinder, personIcon, legend, kindEntry, esc } from './common.js';
import { logosFor, LOGO } from '/logos.js';

const BOX = 140, LABEL = 190;
export async function render(d) {
  const logos = await logosFor(d.participants);
  const ps = d.participants, col = new Map(ps.map((p, i) => [p.id, i])), items = new Map(), used = ps.map((p) => kindEntry(p.kind));
  const lines = (s) => [...wrap((s.unverified ? '? ' : '') + (s.status ? `${s.status.toUpperCase()}: ` : '') + s.label, LABEL, 12), ...(s.tech ? wrap(`[${s.tech}]`, LABEL, 10.5) : [])];
  // Column gaps: wide enough for the labels between neighbours; longer calls share the space.
  const gaps = ps.slice(1).map(() => BOX + 24); let tail = 30, depth = 0;
  (function size(steps, level) { depth = Math.max(depth, level); for (const s of steps) {
    if (s.block) { size(s.steps, level + 1); for (const e of s.else ?? []) size(e.steps, level + 1); continue; }
    const a = col.get(s.from), b = col.get(s.to), w = Math.max(...lines(s).map((l) => measure(l, 12, Boolean(s.status)))) + 30, lo = Math.min(a, b), hi = Math.max(a, b);
    if (a === b) { if (a === ps.length - 1) tail = Math.max(tail, w + 30 - BOX / 2); else gaps[a] = Math.max(gaps[a], w + 36); continue; }
    const have = gaps.slice(lo, hi).reduce((x, y) => x + y, 0); if (w > have) for (let i = lo; i < hi; i++) gaps[i] += (w - have) / (hi - lo);
  } })(d.steps, 0);
  const left = 24 + depth * 12, xs = [left + BOX / 2]; gaps.forEach((g) => xs.push(xs.at(-1) + g));
  const width = xs.at(-1) + BOX / 2 + tail + depth * 12;
  const names = ps.map((p) => wrap((p.unverified ? '? ' : '') + p.label, BOX - 16, 13, true, 2)), techs = ps.map((p) => (p.tech ? wrap(`[${p.tech}]`, BOX - 16 - (logos.has(p.id) ? LOGO + 5 : 0), 10.5, false, 1) : [])), extra = ps.map((p) => (logos.has(p.id) ? 5 : 0));
  const bodyH = Math.max(...ps.map((p, i) => names[i].length * 16 + techs[i].length * 14 + extra[i] + (NODE_KINDS[p.kind].shape === 'cylinder' ? 34 : 20) + (p.status ? 14 : 0)));
  const anyPerson = ps.some((p) => NODE_KINDS[p.kind].shape === 'person'), top = 12 + (anyPerson ? 21 : 0), headerHeight = top + bodyH + 10;
  let header = `<rect x="0" y="0" width="${width}" height="${headerHeight}" fill="#fff"/>`, y = headerHeight + 14, blocks = '', out = '', no = 0;

  (function walk(steps, level) { for (const s of steps) {
    if (s.block) {
      const mark = blocks.length, k = BLOCK_KINDS[s.block], x = 10 + level * 12, w = width - 20 - level * 24, y0 = y, id = 'b:' + ++no; used.push({ ...kindEntry(s.block, BLOCK_KINDS) });
      const word = { retry: 'RETRY', alt: 'EITHER', failure: 'FAILURE' }[s.block], ww = measure(word, 10, true) + 14, title = wrap(s.label, w - ww - 24, 12, true);
      let text = `<rect x="${x}" y="${y0}" width="${ww}" height="18" fill="${k.line}"/>${textLines([word], x + ww / 2, y0 + 13, { size: 10, bold: true, color: '#fff' })}${textLines(title, x + ww + 8, y0 + 13, { bold: true, anchor: 'start' })}`;
      y += 24 + (title.length - 1) * 16; walk(s.steps, level + 1);
      for (const e of s.else ?? []) { const t = wrap(`or: ${e.label}`, w - 24, 12, true); text += `<line x1="${x}" y1="${y + 2}" x2="${x + w}" y2="${y + 2}" stroke="${k.line}" stroke-dasharray="6 4"/>${textLines(t, x + 8, y + 18, { bold: true, anchor: 'start' })}`; y += 26 + (t.length - 1) * 16; walk(e.steps, level + 1); }
      y += 4; blocks = `${blocks.slice(0, mark)}<rect x="${x}" y="${y0}" width="${w}" height="${y - y0}" fill="${k.fill}" stroke="${k.line}" data-block="${id}"/>${blocks.slice(mark)}`; out += text; y += 12; continue;
    }
    const kind = s.kind ?? 'call', a = xs[col.get(s.from)], b = xs[col.get(s.to)], id = 's:' + ++no, t = lines(s), nT = lines({ ...s, tech: null }).length, open = kind !== 'call';
    used.push(LINES[kind === 'call' ? 'sync' : kind]); const dash = LINES[kind === 'call' ? 'sync' : kind].dash, da = dash ? ` stroke-dasharray="${dash}"` : '';
    y += t.length * 15; let g, lx;
    const tw = Math.max(...t.map((l) => measure(l, 12, Boolean(s.status)))) + 6;
    if (a === b) {
      lx = a + 12 + tw / 2; const ly = y - t.length * 15;
      g = `<path d="M${a},${ly + 4} h${tw + 18} v${t.length * 15 + 8} h${-(tw + 18)}" fill="none" stroke="transparent" stroke-width="12"/><path class="edge-of" d="M${a},${ly + 4} h${tw + 18} v${t.length * 15 + 8} H${a}" fill="none" stroke="${SOFT}" stroke-width="1.3"${da}/>${arrow(a, y + 12, Math.PI, SOFT, open)}`;
      g += textLines(t.slice(0, nT), lx, ly + 17, { gap: 15, bold: Boolean(s.status) }) + textLines(t.slice(nT), lx, ly + 17 + nT * 15, { size: 10.5, gap: 15, color: SOFT }); y += 30;
    } else {
      lx = (a + b) / 2; const ty = y - t.length * 15 + 10;
      g = `<line x1="${a}" y1="${y + 4}" x2="${b}" y2="${y + 4}" stroke="transparent" stroke-width="14"/><line class="edge-of" x1="${a}" y1="${y + 4}" x2="${b}" y2="${y + 4}" stroke="${SOFT}" stroke-width="1.3"${da}/>${arrow(b, y + 4, b > a ? 0 : Math.PI, SOFT, open)}`;
      // Labels that cross other lifelines get a backing in the colour behind them.
      g += textLines(t.slice(0, nT), lx, ty, { gap: 15, bold: Boolean(s.status) }) + textLines(t.slice(nT), lx, ty + nT * 15, { size: 10.5, gap: 15, color: SOFT }); y += 22;
    }
    out += `<g data-item="${id}" tabindex="0" role="button" aria-label="${esc(`${s.label}, ${ps[col.get(s.from)].label} to ${ps[col.get(s.to)].label}`)}">${g}</g>`;
    items.set(id, { id, title: s.label, kind: { call: 'Call, waits for the result', reply: 'Reply', async: 'Does not wait for the result' }[kind], tech: s.tech, description: s.description, source: s.source, unverified: s.unverified, status: s.status, near: ['p:' + s.from, 'p:' + s.to], links: [`${ps[col.get(s.from)].label} → ${ps[col.get(s.to)].label}`] });
  } })(d.steps, 0);
  const height = y + 14; let life = '';
  ps.forEach((p, i) => {
    const k = NODE_KINDS[p.kind], id = 'p:' + p.id, x = xs[i] - BOX / 2, shift = p.status ? 14 : 0;
    life += `<line x1="${xs[i]}" y1="${headerHeight - 10}" x2="${xs[i]}" y2="${height - 6}" stroke="${k.line}" stroke-opacity=".55"/>`;
    const shape = k.shape === 'cylinder' ? cylinder(x, top, BOX, bodyH, k) : `${k.shape === 'person' ? personIcon(xs[i], 12, k) : ''}<rect class="edge-of" x="${x}" y="${top}" width="${BOX}" height="${bodyH}" rx="${k.shape === 'person' ? 8 : 3}" fill="${k.fill}" stroke="${k.line}"/>`;
    const th = names[i].length * 16 + techs[i].length * 14 + extra[i], ty = top + shift + (bodyH - shift - th) / 2 + 12 + (k.shape === 'cylinder' ? 6 : 0);
    header += `<g data-item="${esc(id)}" data-box="${x},${top},${BOX},${bodyH}" tabindex="0" role="button" aria-label="${esc(`${p.label}, ${k.name}`)}">${shape}${textLines(names[i], xs[i], ty, { size: 13, bold: true, gap: 16 })}${techLines(techs[i], xs[i], ty + names[i].length * 16 + (extra[i] ? 3 : 0), logos.get(p.id), { size: 10.5 })}${tag(p.status, x + BOX - 3, top + 3)}</g>`;
    const mine = [...items.values()].filter((v) => v.id.startsWith('s:') && v.near.includes(id));
    items.set(id, { id, node: p.id, title: p.label, kind: k.name, tech: p.tech, description: p.description, source: p.source, unverified: p.unverified, status: p.status, near: mine.flatMap((v) => [v.id, ...v.near]), links: mine.map((v) => v.title) });
  });
  if ([...items.values()].some((x) => x.unverified)) used.push(MARKS.unverified);
  return { width, height, svg: blocks + life + out, header, headerHeight, items, legend: (w) => legend(used, w) };
}
