import { FIELD_KINDS, MARKS, SOFT, wrap, measure, textLines, tag, legend, kindEntry, esc } from './common.js';

const LEFT = 86, ROW = 46;
export function render(d) {
  const size = d.rowSize, unit = Math.max(16, Math.min(90, 760 / size)), one = d.unit === 'bits' ? 'bit' : 'byte', items = new Map();
  const count = (n) => `${n} ${n === 1 ? one : d.unit}`;
  const rows = []; let row = null, used = 0, at = 0;
  const open = (label) => { row = { label, cells: [] }; rows.push(row); used = 0; };
  d.fields.forEach((f, i) => {
    const id = 'f:' + f.id, k = FIELD_KINDS[f.kind], start = at === null ? null : at, last = i === d.fields.length - 1;
    const where = start === null ? 'after the variable part' : f.size === null ? `starts at ${start}` : `${start} to ${start + f.size - 1}`;
    items.set(id, { id, node: f.id, title: f.label, kind: k.name, tech: `${f.size === null ? f.sizeLabel : count(f.size)}, ${where}`, description: f.description, source: f.source, unverified: f.unverified, status: f.status, near: [], links: [] });
    const cell = (from, span, extra = {}) => row.cells.push({ f, id, k, from, span, ...extra });
    if (f.size === null) { if (!row || used) open(start ?? '…'); cell(0, size, { variable: true, first: true }); row = null; at = null; return; }
    let left = f.size, first = true, pos = start;
    if (row && used === size) row = null;
    while (left > 0) {
      if (!row || used === size) open(pos ?? '…');
      // A field that fills many rows is shortened: its first row, a break, then its last row.
      const whole = Math.floor(left / size);
      if (used === 0 && !first && whole > 2) { const skip = whole - 1; cell(0, size, { gap: count(skip * size) }); row.label = ''; left -= skip * size; if (pos !== null) pos += skip * size; row = null; continue; }
      const span = Math.min(left, size - used); cell(used, span, { first, more: left > span, cont: !first }); used += span; left -= span; if (pos !== null) pos += span; first = false;
    }
    if (at !== null) at += f.size;
    if (last) row = null;
  });
  let out = '', y = 40; const w = size * unit;
  // Column numbers across the top
  const step = size <= 16 ? 1 : 8;
  for (let i = 0; i < size; i += step) out += textLines([String(i)], LEFT + (step === 1 ? (i + 0.5) * unit : i * unit + 2), 30, { size: 10.5, color: SOFT, anchor: step === 1 ? 'middle' : 'start' });
  if (step > 1) out += textLines([String(size - 1)], LEFT + w - 2, 30, { size: 10.5, color: SOFT, anchor: 'end' });
  out += textLines([d.unit], LEFT - 12, 30, { size: 10.5, color: SOFT, anchor: 'end' });
  const named = new Set();
  // The name goes in the widest part of a field.
  const widest = new Map(); for (const r of rows) for (const c of r.cells) if (!c.gap && (!widest.has(c.id) || c.span > widest.get(c.id).span)) widest.set(c.id, c);
  for (const r of rows) {
    out += textLines([String(r.label)], LEFT - 12, y + ROW / 2 + 4, { size: 11, color: SOFT, anchor: 'end' });
    for (const c of r.cells) {
      const x = LEFT + c.from * unit, cw = c.span * unit, name = widest.get(c.id) === c && !named.has(c.id); let g;
      if (c.gap) g = `<rect class="edge-of" x="${x}" y="${y}" width="${cw}" height="${ROW}" fill="#fff" stroke="${c.k.line}" stroke-dasharray="3 3"/>${textLines([`⋮  ${c.gap} more`], x + cw / 2, y + ROW / 2 + 4, { color: SOFT })}`;
      else {
        g = `<rect class="edge-of" x="${x}" y="${y}" width="${cw}" height="${ROW}" fill="${c.k.fill}" stroke="${c.k.line}"${c.variable ? ' stroke-dasharray="6 4"' : ''}/>`;
        if (name) {
          named.add(c.id); const label = (c.f.unverified ? '? ' : '') + c.f.label, sizeText = c.f.size === null ? c.f.sizeLabel : count(c.f.size);
          if (cw >= 44) { const l = wrap(label, cw - 6, 12, true, 2), two = l.length === 1 && measure(sizeText, 10.5) < cw - 6, ty = y + ROW / 2 + (two ? -2 : l.length === 1 ? 4 : -3); g += textLines(l, x + cw / 2, ty, { bold: true, gap: 14 }) + (two ? textLines([sizeText], x + cw / 2, ty + 15, { size: 10.5, color: SOFT }) : ''); }
          else { const l = wrap(label, ROW - 4, 9.5, true, Math.max(1, Math.floor((cw - 2) / 11))); g += `<g transform="rotate(-90 ${x + cw / 2} ${y + ROW / 2})">${textLines(l, x + cw / 2, y + ROW / 2 + 3 - (l.length - 1) * 5.5, { size: 9.5, bold: true, gap: 11 })}</g>`; }
        } else if (c.cont) g += textLines(['(continued)'], x + cw / 2, y + ROW / 2 + 4, { size: 10.5, color: SOFT });
        if (c.first && cw > 90) g += tag(c.f.status, x + cw - 3, y + 3);
      }
      out += `<g data-item="${esc(c.id)}" data-box="${x},${y},${cw},${ROW}"${name || c.variable ? ` tabindex="0" role="button" aria-label="${esc(`${c.f.label}, ${items.get(c.id).tech}`)}"` : ''}>${g}</g>`;
    }
    y += ROW;
  }
  const entries = d.fields.map((f) => kindEntry(f.kind, FIELD_KINDS));
  if (d.fields.some((f) => f.size === null)) entries.push({ key: 'variable', name: 'Variable length', fill: '#fff', stroke: SOFT, dash: '6 4' });
  if (d.fields.some((f) => f.unverified)) entries.push(MARKS.unverified);
  return { width: LEFT + w + 24, height: y + 16, svg: out, items, legend: (lw) => legend(entries, lw) };
}
