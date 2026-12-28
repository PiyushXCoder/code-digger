import { NODE_KINDS, FIELD_KINDS, BLOCK_KINDS } from '/kinds.js';
import { logo, LOGO } from '/logos.js';

export const FONT = 'Arial, Helvetica, Liberation Sans, sans-serif';
export const INK = '#202122', SOFT = '#54595d';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ctx = document.createElement('canvas').getContext('2d');
export function measure(s, size = 12, bold = false) { ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; return ctx.measureText(s).width; }

/** Wrap to a width, breaking long words; cut with an ellipsis after maxLines (the tooltip has it all). */
export function wrap(s, width, size = 12, bold = false, maxLines = Infinity) {
  const lines = []; let line = '';
  for (let word of String(s ?? '').split(/\s+/).filter(Boolean)) {
    if (line && measure(`${line} ${word}`, size, bold) <= width) { line += ` ${word}`; continue; }
    if (line) lines.push(line);
    while (measure(word, size, bold) > width && word.length > 1) {
      let n = word.length - 1; while (n > 1 && measure(word.slice(0, n), size, bold) > width) n--;
      lines.push(word.slice(0, n)); word = word.slice(n);
    }
    line = word;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    let last = lines[maxLines - 1];
    while (last && measure(last + '…', size, bold) > width) last = last.slice(0, -1);
    return [...lines.slice(0, maxLines - 1), last.trimEnd() + '…'];
  }
  return lines;
}
export function textLines(lines, x, y, { size = 12, bold = false, color = INK, anchor = 'middle', gap = size * 1.3, strike = false, italic = false } = {}) {
  return lines.map((l, i) => `<text x="${x}" y="${y + i * gap}" font-family="${FONT}" font-size="${size}"${bold ? ' font-weight="bold"' : ''}${italic ? ' font-style="italic"' : ''}${strike ? ' text-decoration="line-through"' : ''} fill="${color}" text-anchor="${anchor}">${esc(l)}</text>`).join('');
}
/** The technology line, with the product's logo in front when it has one. */
export function techLines(lines, cx, y, l, opts = {}) {
  if (!l || !lines.length) return textLines(lines, cx, y, { color: SOFT, ...opts });
  const size = opts.size ?? 12, gap = opts.gap ?? size * 1.3, dx = (LOGO + 5) / 2;
  return logo(l, cx + dx - measure(lines[0], size) / 2 - LOGO - 5, y - size / 2 - LOGO / 2 + 2) + textLines(lines.slice(0, 1), cx + dx, y, { color: SOFT, ...opts }) + textLines(lines.slice(1), cx, y + gap, { color: SOFT, ...opts });
}
/** Arrow heads are drawn as paths, not markers, so ids never clash between charts on one page. */
export function arrow(x, y, angle, color, open = false) {
  const p = (r, a) => `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`;
  const pts = `${p(9, angle + Math.PI - 0.42)} ${x.toFixed(1)},${y.toFixed(1)} ${p(9, angle + Math.PI + 0.42)}`;
  return open ? `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.3"/>` : `<polygon points="${pts}" fill="${color}"/>`;
}
export function tag(status, x, y) {
  if (!status) return '';
  const label = status.toUpperCase(), w = measure(label, 9, true) + 10;
  return `<g class="tag"><rect x="${x - w}" y="${y}" width="${w}" height="15" fill="#fff" stroke="${INK}"/><text x="${x - w / 2}" y="${y + 11}" font-family="${FONT}" font-size="9" font-weight="bold" fill="${INK}" text-anchor="middle">${label}</text></g>`;
}
export const cylinder = (x, y, w, h, k, extra = '') => {
  const r = 9;
  return `<path class="edge-of" d="M${x},${y + r} v${h - 2 * r} a${w / 2},${r} 0 0 0 ${w},0 v${-(h - 2 * r)}" fill="${k.fill}" stroke="${k.line}"${extra}/><ellipse class="edge-of" cx="${x + w / 2}" cy="${y + r}" rx="${w / 2}" ry="${r}" fill="${k.fill}" stroke="${k.line}"${extra}/>`;
};
export const personIcon = (cx, y, k, extra = '') => `<circle cx="${cx}" cy="${y + 11}" r="10" fill="${k.fill}" stroke="${k.line}"${extra}/>`;

/** Built from what the chart uses, so it is always complete. */
export function legend(entries, width) {
  const seen = new Map(entries.map((e) => [e.key, e])); let x = 0, y = 4, out = '';
  for (const e of seen.values()) {
    const w = 34 + measure(e.name, 12) + 20;
    if (x && x + w > width) { x = 0; y += 24; }
    const cy = y + 9; let mark;
    if (e.line) mark = `<line x1="${x}" y1="${cy}" x2="${x + 18}" y2="${cy}" stroke="${SOFT}" stroke-width="1.3"${e.dash ? ` stroke-dasharray="${e.dash}"` : ''}/>${arrow(x + 26, cy, 0, SOFT, e.open)}`;
    else if (e.shape === 'cylinder') mark = `<path d="M${x + 3},${y + 4} v10 a10,3 0 0 0 20,0 v-10" fill="${e.fill}" stroke="${e.stroke}"/><ellipse cx="${x + 13}" cy="${y + 4}" rx="10" ry="3" fill="${e.fill}" stroke="${e.stroke}"/>`;
    else if (e.shape === 'person') mark = `<circle cx="${x + 13}" cy="${y + 4}" r="4" fill="${e.fill}" stroke="${e.stroke}"/><rect x="${x + 4}" y="${y + 8}" width="18" height="9" rx="3" fill="${e.fill}" stroke="${e.stroke}"/>`;
    else if (e.shape === 'start' || e.shape === 'end') mark = `<circle cx="${x + 13}" cy="${cy}" r="7" fill="${e.shape === 'end' ? '#fff' : e.stroke}" stroke="${e.stroke}"/>${e.shape === 'end' ? `<circle cx="${x + 13}" cy="${cy}" r="4" fill="${e.stroke}"/>` : ''}`;
    else if (e.text) mark = `<text x="${x + 13}" y="${cy + 5}" font-family="${FONT}" font-size="14" font-weight="bold" fill="${INK}" text-anchor="middle">${esc(e.text)}</text>`;
    else mark = `<rect x="${x + 2}" y="${y + 2}" width="22" height="14" rx="${e.shape === 'round' ? 6 : 1}" fill="${e.fill}" stroke="${e.stroke}"${e.dash ? ` stroke-dasharray="${e.dash}"` : ''}/>`;
    out += `${mark}<text x="${x + 32}" y="${cy + 4}" font-family="${FONT}" font-size="12" fill="${INK}">${esc(e.name)}</text>`;
    x += w;
  }
  return { svg: out, height: y + 22 };
}
export function kindEntry(kind, table = NODE_KINDS) {
  const k = table[kind];
  return { key: kind, name: k.name, shape: k.shape, fill: k.fill, stroke: k.line, dash: k.shape === 'boundary' ? '6 4' : null };
}
export const LINES = {
  sync: { key: 'sync', name: 'Call, waits for the result', line: true },
  async: { key: 'async', name: 'Does not wait for the result', line: true, dash: '6 4', open: true },
  reply: { key: 'reply', name: 'Reply', line: true, dash: '2 3', open: true },
  flow: { key: 'flow', name: 'Data moves', line: true },
  step: { key: 'step', name: 'Moves to the next state', line: true },
  uses: { key: 'uses', name: 'Uses', line: true },
};
export const MARKS = {
  opens: { key: 'opens', name: 'Double-click to open the level below', text: '+' },
  unverified: { key: 'unverified', name: 'Unverified: not confirmed in the code', text: '?' },
};
export { NODE_KINDS, FIELD_KINDS, BLOCK_KINDS };
