import { NODE_KINDS, LINES, MARKS, INK, SOFT, wrap, measure, textLines, arrow, tag, cylinder, personIcon, legend, kindEntry, esc } from './common.js';
import { TYPES, isBoundary } from '/kinds.js';

let elk;
const PAD = 12, WIDTH = 190, SIDE_WIDTH = 156;
/** Which boxes can open a lower level: the C4 kind for this level, or any box that already has one. */
export const canOpen = (d, n) => Boolean(n.child) || (NODE_KINDS[n.kind]?.opens === d.type && n.status !== 'removed');

function box(d, n, WIDE) {
  const k = NODE_KINDS[n.kind];
  if (k.shape === 'start' || k.shape === 'end') return { n, k, w: 22, h: 22 };
  const inner = WIDE - 2 * PAD;
  const name = wrap((n.unverified ? '? ' : '') + n.label, inner - (canOpen(d, n) ? 18 : 0), 13, true, 3);
  const tech = n.tech ? wrap(`[${n.tech}]`, inner, 11, false, 2) : [];
  const members = (n.members ?? []).slice(0, 10).map((m) => wrap(m, inner, 11, false, 1)[0]); if ((n.members?.length ?? 0) > 10) members.push('…');
  const desc = members.length ? [] : wrap(n.description, inner, 11.5, false, 4);
  const top = (k.shape === 'person' ? 22 : k.shape === 'cylinder' ? 18 : 0) + (n.status ? 14 : 0);
  const h = top + PAD + name.length * 17 + tech.length * 15 + (desc.length ? 5 + desc.length * 15 : 0) + (members.length ? 12 + members.length * 15 : 0) + PAD - 4;
  return { n, k, w: WIDE, h, top, name, tech, desc, members };
}
function drawBox(b, x, y, openable) {
  const { n, k, w, h } = b, cx = x + w / 2, removed = n.status === 'removed', extra = removed || n.unverified ? ' stroke-dasharray="3 3"' : '';
  if (k.shape === 'start') return `<circle class="edge-of" cx="${cx}" cy="${y + h / 2}" r="9" fill="${k.fill}" stroke="${k.line}"/>`;
  if (k.shape === 'end') return `<circle class="edge-of" cx="${cx}" cy="${y + h / 2}" r="10" fill="#fff" stroke="${k.line}"/><circle cx="${cx}" cy="${y + h / 2}" r="6" fill="${k.fill}"/>`;
  let s = '';
  if (k.shape === 'person') s += `${personIcon(cx, y, k)}<rect class="edge-of" x="${x}" y="${y + 21}" width="${w}" height="${h - 21}" rx="8" fill="${k.fill}" stroke="${k.line}"${extra}/>`;
  else if (k.shape === 'cylinder') s += cylinder(x, y, w, h, k, extra);
  else s += `<rect class="edge-of" x="${x}" y="${y}" width="${w}" height="${h}" rx="${k.shape === 'round' ? 14 : k.shape === 'class' ? 0 : 3}" fill="${k.fill}" stroke="${k.line}"${extra}/>`;
  let ty = y + b.top + PAD + 9;
  s += textLines(b.name, cx, ty, { size: 13, bold: true, gap: 17, strike: removed }); ty += b.name.length * 17 - 2;
  s += textLines(b.tech, cx, ty, { size: 11, color: SOFT, gap: 15 }); ty += b.tech.length * 15;
  if (b.members.length) { s += `<line x1="${x}" y1="${ty - 6}" x2="${x + w}" y2="${ty - 6}" stroke="${k.line}"/>`; s += textLines(b.members, x + PAD, ty + 9, { size: 11, anchor: 'start', gap: 15 }); }
  else s += textLines(b.desc, cx, ty + 5, { size: 11.5, gap: 15 });
  const tagY = k.shape === 'person' ? y + 24 : k.shape === 'cylinder' ? y + 20 : y + 4;
  s += tag(n.status, x + w - 4, tagY);
  if (openable) { const oy = (k.shape === 'person' ? y + 21 : y) + (n.status ? 20 : 4); s += `<g class="plus"><rect x="${x + w - 19}" y="${oy}" width="15" height="15" fill="#fff" stroke="${k.line}"/><path d="M${x + w - 15},${oy + 7.5} h7 M${x + w - 11.5},${oy + 4} v7" stroke="${k.line}" stroke-width="1.5"/></g>`; }
  return s;
}

export async function render(d, width = 940) {
  elk ??= new window.ELK();
  // Sideways, every box and label adds to the width, so both are narrower there.
  const layout = async (direction) => {
    const side = direction === 'RIGHT', room = side ? 84 : 130;
    const boxes = new Map(d.nodes.map((n) => [n.id, isBoundary(n.kind) ? { n, k: NODE_KINDS[n.kind], boundary: true } : box(d, n, side ? SIDE_WIDTH : WIDTH)]));
    const labelOf = (e) => [...wrap((e.unverified ? '? ' : '') + (e.status ? `${e.status.toUpperCase()}: ` : '') + e.label, room, 11.5, Boolean(e.status)), ...(e.tech ? wrap(`[${e.tech}]`, room, 10.5) : [])];
    const labels = d.edges.map(labelOf), names = d.edges.map((e) => labelOf({ ...e, tech: null }).length);
    const build = (parent) => d.nodes.filter((n) => (n.parent ?? null) === parent).map((n) => {
      const b = boxes.get(n.id);
      if (!b.boundary) return { id: 'n:' + n.id, width: b.w, height: b.h };
      const title = `${n.label}${n.tech ? ` [${n.tech}]` : ''}`, min = measure(title, 12, true) + 40;
      const kids = build(n.id);
      return kids.length ? { id: 'n:' + n.id, children: kids, layoutOptions: { 'elk.padding': '[top=40,left=22,bottom=22,right=22]', 'elk.nodeSize.constraints': 'MINIMUM_SIZE', 'elk.nodeSize.minimum': `(${min},60)` } } : { id: 'n:' + n.id, width: Math.max(min, 180), height: 60 };
    });
    const out = await elk.layout({ id: 'root', children: build(null), layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': direction, 'elk.hierarchyHandling': 'INCLUDE_CHILDREN', 'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '46', 'elk.layered.spacing.nodeNodeBetweenLayers': side ? '18' : '28', 'elk.spacing.edgeNode': '22', 'elk.spacing.edgeEdge': '16', 'elk.layered.spacing.edgeNodeBetweenLayers': side ? '10' : '16', 'elk.layered.spacing.edgeEdgeBetweenLayers': '14',
      'elk.spacing.edgeLabel': '5', 'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX', 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES', 'elk.json.shapeCoords': 'ROOT', 'elk.json.edgeCoords': 'ROOT', 'elk.padding': '[top=16,left=16,bottom=16,right=16]' },
      edges: d.edges.map((e, i) => ({ id: 'e:' + i, sources: ['n:' + e.from], targets: ['n:' + e.to],
        labels: [{ text: ' ', width: Math.max(...labels[i].map((l) => measure(l, 11.5, Boolean(e.status)))) + 8, height: labels[i].length * 14 + 4, layoutOptions: { 'elk.edgeLabels.placement': 'CENTER' } }] })) });
    return { out, boxes, labels, names };
  };
  // Top to bottom reads best. Go left to right when that avoids scrolling and the text stays readable.
  const scale = ({ out }) => Math.min(1, width / out.width, 680 / out.height);
  let best = await layout('DOWN');
  if (scale(best) < 0.85) { const side = await layout('RIGHT'); if (scale(side) >= 0.75 || scale(side) > scale(best) * 1.1) best = side; }
  const { out, boxes, labels, names } = best;

  const at = new Map(); (function walk(list) { for (const c of list ?? []) { at.set(c.id, c); walk(c.children); } })(out.children);
  const items = new Map(); let back = '', lines = '', front = '', texts = '';
  for (const n of d.nodes) {
    const b = boxes.get(n.id), p = at.get('n:' + n.id), id = 'n:' + n.id, open = !b.boundary && canOpen(d, n);
    const near = d.edges.flatMap((e, i) => (e.from === n.id || e.to === n.id ? ['e:' + i, 'n:' + e.from, 'n:' + e.to] : []));
    items.set(id, { id, node: n.id, title: n.label, kind: b.k.name, tech: n.tech, description: n.description, source: n.source, unverified: n.unverified, status: n.status, members: n.members, open, child: n.child, boundary: b.boundary, near,
      links: d.edges.filter((e) => e.from === n.id || e.to === n.id).map((e) => (e.from === n.id ? `${e.label} → ${boxes.get(e.to).n.label}` : `${boxes.get(e.from).n.label} → ${e.label}`)) });
    const attrs = `data-item="${esc(id)}" tabindex="0" role="button" aria-label="${esc(`${n.label}, ${b.k.name}${open ? ', opens the level below' : ''}`)}"`;
    if (b.boundary) back += `<g ${attrs} class="near"><rect class="edge-of" x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" fill="none" stroke="${b.k.line}" stroke-dasharray="6 4"/><rect x="${p.x + 1}" y="${p.y + 1}" width="${p.width - 2}" height="28" fill="#fff" fill-opacity="0"/>${textLines([`${n.unverified ? '? ' : ''}${n.label}${n.tech ? ` [${n.tech}]` : ''}`], p.x + 12, p.y + 20, { size: 12, bold: true, anchor: 'start', color: b.k.line === '#777777' ? SOFT : b.k.line })}${tag(n.status, p.x + p.width - 6, p.y + 6)}</g>`;
    else front += `<g ${attrs} data-box="${p.x},${p.y},${p.width},${p.height}">${drawBox(b, p.x, p.y, open)}</g>`;
  }
  out.edges.forEach((e, i) => {
    const m = d.edges[i], id = 'e:' + i, color = m.status === 'removed' ? '#a2a9b1' : SOFT;
    const s = e.sections[0], pts = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint], z = pts.at(-1), y = pts.at(-2);
    const dash = m.async ? ' stroke-dasharray="6 4"' : '', path = 'M' + pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' L');
    lines += `<g data-item="${id}"><path d="${path}" fill="none" stroke="transparent" stroke-width="12"/><path class="edge-of" d="${path}" fill="none" stroke="${color}" stroke-width="1.3"${dash}/>${arrow(z.x, z.y, Math.atan2(z.y - y.y, z.x - y.x), color, Boolean(m.async))}</g>`;
    const l = e.labels[0], n = names[i], cx = l.x + l.width / 2;
    texts += `<g data-item="${id}" data-label="${l.x},${l.y},${l.width},${l.height}"><rect x="${l.x}" y="${l.y}" width="${l.width}" height="${l.height}" fill="#fff"/>${textLines(labels[i].slice(0, n), cx, l.y + 12, { size: 11.5, gap: 14, bold: Boolean(m.status), strike: m.status === 'removed' })}${textLines(labels[i].slice(n), cx, l.y + 12 + n * 14, { size: 10.5, gap: 14, color: SOFT })}</g>`;
    items.set(id, { id, title: m.label, kind: m.async ? 'Connection, does not wait' : 'Connection', tech: m.tech, description: m.description, source: m.source, unverified: m.unverified, status: m.status, near: ['n:' + m.from, 'n:' + m.to], links: [`${boxes.get(m.from).n.label} → ${boxes.get(m.to).n.label}`] });
  });
  const used = d.nodes.map((n) => kindEntry(n.kind)), plain = d.type === 'state' ? LINES.step : d.type === 'dataflow' ? LINES.flow : d.type === 'c4-code' ? LINES.uses : LINES.sync;
  if (d.edges.some((e) => !e.async)) used.push(plain);
  if (d.edges.some((e) => e.async)) used.push(LINES.async);
  if (d.nodes.some((n) => canOpen(d, n))) used.push(MARKS.opens);
  if ([...d.nodes, ...d.edges].some((x) => x.unverified)) used.push(MARKS.unverified);
  return { width: out.width, height: out.height, svg: back + lines + front + texts, items, legend: (w) => legend(used, w), name: TYPES[d.type].name, ink: INK };
}
