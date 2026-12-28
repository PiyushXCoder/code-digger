import { api, el } from './net.js';
import { esc, FONT, SOFT, INK, wrap, textLines } from './charts/common.js';
import { TYPES, NODE_KINDS } from '/kinds.js';

const tip = document.getElementById('tip'), SVG = 'http://www.w3.org/2000/svg', MAX_H = 680, MAX_W = 1000, READABLE = 0.85, MIN_H = 120;
// On the page a chart follows the theme. The drawing itself, and so a download, stays light.
const themed = (svg) => svg.replace(/(fill|stroke)="#([0-9a-f]+)"/g, '$1="var(--c$2,#$2)"');
let pinned = null; // the figure that owns the pinned tooltip
export function unpin() { pinned?.focusOn(null); pinned = null; tip.hidden = true; tip.classList.remove('pinned'); }
document.addEventListener('pointerdown', (e) => { if (pinned && !tip.contains(e.target) && !e.target.closest?.('[data-item]')) unpin(); });
const renderers = { graph: () => import('./charts/graph.js'), sequence: () => import('./charts/sequence.js'), layout: () => import('./charts/layout.js') };

export class Figure {
  /** hooks: ask(about), ancestors(key), openSource(link), requests(), command, onMove(figure) */
  constructor(key, { feature, number, hooks }) {
    Object.assign(this, { key, feature, number, hooks, z: { s: 1, x: 0, y: 0 }, pending: null, trail: null });
    this.node = el('figure', { 'aria-label': 'Diagram' });
    this.node.addEventListener('keydown', (e) => this.onKey(e));
    new ResizeObserver(() => { const w = this.node.clientWidth; if (this.view && w && w !== this.lastW) { this.lastW = w; this.fit(true); } }).observe(this.node);
    document.addEventListener('fullscreenchange', () => { if (this.view) { const on = document.fullscreenElement === this.node; if (on) this.node.append(tip); else document.body.append(tip); requestAnimationFrame(() => this.fit(true)); } });
  }
  async load(key = this.key) {
    const turn = (this.turn = (this.turn ?? 0) + 1);
    try {
      const r = await api('GET', 'diagram', { id: key, feature: key.includes('/') ? null : this.feature });
      const { render } = await renderers[TYPES[r.diagram.type]?.renderer ?? 'graph'](), chart = await render(r.diagram);
      if (turn !== this.turn) return;
      if (pinned === this) unpin();
      const moved = this.shown !== r.key; if (moved) this.tall = null; Object.assign(this, { key: r.key, shown: r.key, data: r, chart, text: JSON.stringify(r) }); this.draw(); if (moved) this.hooks.onMove?.(this);
    } catch (e) {
      if (turn !== this.turn || (e.offline && this.view)) return;
      this.view = null; this.node.replaceChildren(el('div', { className: 'note bad' }, `This diagram can't be drawn: ${e.message}`));
    }
  }
  /** Files changed: redraw only if this diagram did, and open a level that has just been drawn. */
  async refresh() {
    if (this.pending) {
      const r = await api('GET', 'diagram', { id: this.pending.from }).catch(() => null), child = r?.diagram.nodes?.find((n) => n.id === this.pending.node)?.child;
      if (child) { this.pending = null; return this.load(this.childKey(r.key, child)); }
    }
    const r = await api('GET', 'diagram', { id: this.key }).catch(() => null);
    if (!r || JSON.stringify(r) !== this.text) return this.load();
  }
  childKey(from, child) { return from.includes('/') && this.hooks.has(`${from.split('/')[0]}/${child}`) ? `${from.split('/')[0]}/${child}` : child; }

  draw() {
    const { diagram: d, problems, stale } = this.data, up = this.hooks.ancestors(this.key);
    const crumbs = up.length ? el('div', { className: 'crumbs' }, up.flatMap((a) => [el('button', { className: 'link', onclick: () => this.load(a.key) }, a.title), ' › ']), d.title) : null;
    const btn = (label, title, fn) => el('button', { title, 'aria-label': title, onclick: fn }, label);
    this.svg = document.createElementNS(SVG, 'svg'); this.svg.setAttribute('class', 'view'); this.svg.setAttribute('role', 'group'); this.svg.setAttribute('aria-label', d.title);
    this.svg.innerHTML = themed(`<g class="body">${this.chart.svg}</g>${this.chart.header ? `<g class="header">${this.chart.header}</g>` : ''}`);
    this.view = this.svg;
    this.legendSvg = document.createElementNS(SVG, 'svg'); this.legendSvg.setAttribute('class', 'legend'); this.legendSvg.setAttribute('role', 'img'); this.legendSvg.setAttribute('aria-label', 'Legend');
    this.wait = el('div', { className: 'waiting', hidden: true });
    const notes = [];
    if (problems.length) notes.push(el('div', { className: 'note bad' }, 'This diagram did not pass its check:', el('ul', {}, problems.slice(0, 5).map((p) => el('li', {}, p)))));
    if (stale.length) notes.push(el('div', { className: 'note' }, `May be out of date. Changed since it was drawn: ${stale.join(', ')}. `, el('button', { onclick: () => this.hooks.request({ kind: 'draw', diagram: this.key, text: `Redraw ${d.title}` }) }, 'Redraw')));
    this.node.replaceChildren(...[
      el('div', { className: 'head' }, el('b', {}, d.title), crumbs, el('div', { className: 'tools' },
        btn('−', 'Zoom out', () => this.zoom(1 / 1.25)), btn('+', 'Zoom in', () => this.zoom(1.25)), btn('Fit', 'Fit the whole chart', () => this.fit()), btn('Full screen', 'Full screen', () => (document.fullscreenElement ? document.exitFullscreen() : this.node.requestFullscreen())), btn('SVG', 'Download as SVG', () => this.download()),
        btn('Ask', 'Ask about this diagram', () => this.hooks.ask({ diagram: this.key, label: d.title })))),
      el('p', { className: 'desc' }, d.description), ...notes, this.svg, this.grip(), this.legendSvg, this.wait,
      el('figcaption', {}, el('b', {}, `Figure ${this.number}. `), `${TYPES[d.type].name}. Answers: ${d.question}`)].filter(Boolean));
    this.events(); this.fit(true); this.showPending();
  }
  /** The bar under the chart: drag it, or use the arrow keys, to change the height. Double-click puts it back. */
  grip() {
    const g = this.bar = el('div', { className: 'grip', tabIndex: 0, title: 'Drag to change the height. Double-click to reset.', role: 'separator', 'aria-orientation': 'horizontal', 'aria-label': 'Chart height', 'aria-valuemin': MIN_H });
    let from = null; const height = () => +this.svg.getAttribute('height');
    g.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); g.focus({ preventScroll: true }); g.setPointerCapture(e.pointerId); from = { y: e.pageY, h: height() }; });
    g.addEventListener('pointermove', (e) => { if (!from) return; this.setHeight(from.h + e.pageY - from.y); if (e.clientY > innerHeight - 40) scrollBy(0, 16); });
    for (const t of ['pointerup', 'pointercancel']) g.addEventListener(t, () => { from = null; });
    g.addEventListener('dblclick', () => { this.tall = null; this.fit(true); });
    g.addEventListener('keydown', (e) => { const by = { ArrowDown: 40, ArrowUp: -40, PageDown: 200, PageUp: -200 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); this.setHeight(height() + by); } });
    return g;
  }
  /** Only the frame changes. The chart keeps its zoom and place. */
  setHeight(h) { this.tall = Math.max(MIN_H, Math.round(h)); this.svg.setAttribute('height', this.tall); this.bar.setAttribute('aria-valuenow', this.tall); }
  apply() {
    const { s, x, y } = this.z; this.svg.querySelector('.body').setAttribute('transform', `translate(${x} ${y}) scale(${s})`);
    // Keep participant names in sight while the rest is dragged up.
    this.svg.querySelector('.header')?.setAttribute('transform', `translate(${x} ${Math.max(0, y)}) scale(${s})`);
  }
  fit(first = false) {
    const full = document.fullscreenElement === this.node, w = this.svg.clientWidth || this.node.clientWidth - 18, c = this.chart;
    // The pane is full width so there is room to zoom and drag, but the chart itself stays modest.
    const roomy = full ? Infinity : Math.max(READABLE, MAX_W / c.width);
    // First view: keep text readable and let the page scroll. "Fit" shows the whole chart in the same frame.
    if (full) this.svg.setAttribute('height', window.innerHeight - 230);
    else if (first) { const s = Math.min(1, roomy, w / c.width, Math.max(READABLE, MAX_H / c.height)); this.svg.setAttribute('height', this.tall ?? Math.max(MIN_H, Math.min(1200, c.height * s))); }
    const wide = w / c.width, s = Math.min(full ? 1.6 : 1, roomy, wide, first && !full ? Infinity : +this.svg.getAttribute('height') / c.height, first && !full ? Math.max(READABLE, MAX_H / c.height) : Infinity);
    const H = +this.svg.getAttribute('height'); this.z = { s, x: Math.max(0, (w - c.width * s) / 2), y: Math.max(0, (H - c.height * s) / 2) }; this.apply(); this.bar.setAttribute('aria-valuenow', Math.round(H));
    const l = this.chart.legend(Math.max(200, w - 4)); this.legendSvg.innerHTML = themed(l.svg); this.legendSvg.setAttribute('height', l.height); this.legendSvg.setAttribute('width', '100%');
  }
  zoom(by, px = this.svg.clientWidth / 2, py = +this.svg.getAttribute('height') / 2) {
    const z = this.z, s = Math.min(5, Math.max(0.15, z.s * by)), k = s / z.s; this.z = { s, x: px - (px - z.x) * k, y: py - (py - z.y) * k }; this.apply();
  }

  events() {
    const svg = this.svg, idOf = (t) => t.closest?.('[data-item]')?.dataset.item; let drag = null, moved = false;
    svg.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = svg.getBoundingClientRect(); this.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    svg.addEventListener('pointerdown', (e) => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, z: { ...this.z }, id: e.pointerId }; moved = false; });
    svg.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!moved && Math.hypot(dx, dy) > 4) { moved = true; svg.setPointerCapture(drag.id); svg.classList.add('drag'); unpin(); this.focusOn(null); tip.hidden = true; }
        if (moved) { this.z = { ...this.z, x: drag.z.x + dx, y: drag.z.y + dy }; this.apply(); return; }
      }
      if (pinned) return;
      const id = idOf(e.target); if (id) { this.focusOn(id); this.showTip(id, e.clientX, e.clientY); } else { this.focusOn(null); tip.hidden = true; }
    });
    const end = () => { drag = null; svg.classList.remove('drag'); };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    svg.addEventListener('pointerleave', () => { if (!pinned && !drag) { this.focusOn(null); tip.hidden = true; } });
    svg.addEventListener('click', (e) => { if (moved) return; const id = idOf(e.target); if (id) this.pin(id, e.clientX, e.clientY); else unpin(); });
    svg.addEventListener('dblclick', (e) => { e.preventDefault(); if (moved) return; const id = idOf(e.target); if (id) this.open(id); });
    svg.addEventListener('focusin', (e) => { const g = e.target.closest('[data-item]'); if (!g?.matches(':focus-visible') || pinned) return; this.reveal(g); const r = g.getBoundingClientRect(); this.focusOn(g.dataset.item); this.showTip(g.dataset.item, r.right, r.top); });
    svg.addEventListener('focusout', () => { if (!pinned) { this.focusOn(null); tip.hidden = true; } });
  }
  reveal(g) {
    const r = g.getBoundingClientRect(), v = this.svg.getBoundingClientRect(); let dx = 0, dy = 0;
    if (r.left < v.left) dx = v.left - r.left + 12; else if (r.right > v.right) dx = v.right - r.right - 12;
    if (r.top < v.top) dy = v.top - r.top + 12; else if (r.bottom > v.bottom) dy = v.bottom - r.bottom - 12;
    if ((dx || dy) && !g.closest('.header')) { this.z = { ...this.z, x: this.z.x + dx, y: this.z.y + dy }; this.apply(); }
  }
  onKey(e) {
    const g = e.target.closest?.('[data-item]');
    if (e.key === 'Enter' && g) { e.preventDefault(); const it = this.chart.items.get(g.dataset.item); if (it.open) this.open(it.id); else { const r = g.getBoundingClientRect(); this.pin(it.id, r.right, r.top); } }
    else if (e.key === 'Escape' && !document.fullscreenElement) { if (pinned) unpin(); else this.up(); }
    else if (this.view && !e.ctrlKey && !e.metaKey && ['+', '=', '-', '0'].includes(e.key)) { e.preventDefault(); if (e.key === '0') this.fit(); else this.zoom(e.key === '-' ? 1 / 1.25 : 1.25); }
  }
  async up() { const a = this.hooks.ancestors(this.key).at(-1); if (!a) return; await this.load(a.key); this.svg?.querySelector('[data-item][tabindex]')?.focus(); }

  focusOn(id) {
    if (!this.svg) return; const it = id && this.chart.items.get(id), on = it && !it.boundary && it.near.length > 0;
    this.svg.classList.toggle('focus', Boolean(on)); const near = new Set(on ? [id, ...it.near] : []);
    for (const g of this.svg.querySelectorAll('[data-item]')) { const i = this.chart.items.get(g.dataset.item); g.classList.toggle('near', Boolean(i?.boundary) || near.has(g.dataset.item)); }
  }
  showTip(id, x, y, pin = false) {
    const it = this.chart.items.get(id), d = this.data.diagram, list = (title, xs) => (xs?.length ? [el('div', { className: 'kind' }, title), el('ul', {}, xs.slice(0, 8).map((v) => el('li', {}, v)), xs.length > 8 ? el('li', {}, `and ${xs.length - 8} more`) : null)] : []);
    tip.replaceChildren(...[el('b', {}, it.title), el('div', { className: 'kind' }, [it.kind, it.tech, it.status && `${it.status} in this proposal`].filter(Boolean).join(' · ')), it.description ? el('p', {}, it.description) : null,
      ...list('Members', it.members), ...list(it.id.startsWith('e:') || it.id.startsWith('s:') ? 'Between' : 'Connections', it.links), ...(it.source?.length ? [el('div', { className: 'kind' }, 'Source'), el('ul', {}, it.source.map((s) => el('li', {}, pin ? el('button', { className: 'link', onclick: () => this.hooks.openSource(s) }, s) : s)))] : []),
      it.unverified ? el('p', { className: 'warn' }, 'Unverified: Claude could not confirm this in the code.') : null,
      pin ? el('div', { className: 'acts' }, it.open ? el('button', { onclick: () => this.open(id) }, it.child ? 'Open the level below' : 'Draw the level below') : null, el('button', { onclick: () => { unpin(); this.hooks.ask({ diagram: this.key, node: it.node ?? null, label: `${it.title} (${d.title})` }); } }, 'Ask about this')) : el('div', { className: 'hint' }, `Click to keep this open${it.open ? '. Double-click for the level below.' : ''}`)].filter(Boolean));
    tip.classList.toggle('pinned', pin); tip.hidden = false;
    const r = tip.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight; let left = x + 16, top = y + 16;
    if (left + r.width > W - 8) left = x - r.width - 16; if (top + r.height > H - 8) top = H - r.height - 8;
    tip.style.left = `${Math.max(8, Math.min(left, W - r.width - 8))}px`; tip.style.top = `${Math.max(8, top)}px`;
  }
  pin(id, x, y) { if (pinned && pinned !== this) unpin(); pinned = this; this.focusOn(id); this.showTip(id, x, y, true); }

  async open(id) {
    const it = this.chart.items.get(id); if (!it?.open) return; unpin();
    if (it.child) { await this.load(this.childKey(this.key, it.child)); this.svg?.querySelector('[data-item][tabindex]')?.focus({ preventScroll: true }); return; }
    this.pending = { from: this.key, node: it.node, title: it.title }; this.showPending();
    await this.hooks.request({ kind: 'draw', diagram: this.key, node: it.node, text: `Draw the level below ${it.title}` }); this.showPending();
  }
  /** Tell the user what is happening to the level they asked for. */
  showPending() {
    if (!this.wait) return; const p = this.pending;
    const r = this.hooks.requests().find((x) => x.kind === 'draw' && x.diagram === this.key && (!p || p.from !== this.key || x.node === p.node));
    if (r && !p && r.node) this.pending = { from: this.key, node: r.node, title: r.text.replace(/^Draw the level below /, '') };
    if (!r && !(p && p.from === this.key)) { this.wait.hidden = true; return; }
    this.wait.hidden = false; this.wait.replaceChildren(el('b', {}, `Drawing "${this.pending?.title ?? this.data.diagram.title}"... `), this.hooks.explain(r));
  }

  download() {
    const c = this.chart, d = this.data.diagram, w = Math.max(c.width, 480), lead = wrap(d.description, w - 32, 12.5), l = c.legend(w - 32), top = 38 + lead.length * 17 + 8, h = top + c.height + l.height + 34;
    const s = `<svg xmlns="${SVG}" width="${Math.ceil(w)}" height="${Math.ceil(h)}" viewBox="0 0 ${Math.ceil(w)} ${Math.ceil(h)}"><title>${esc(d.title)}</title><desc>${esc(d.description)}</desc><rect width="100%" height="100%" fill="#fff"/>${textLines([d.title], 16, 26, { size: 17, bold: true, anchor: 'start', color: INK })}${textLines(lead, 16, 46, { size: 12.5, anchor: 'start', gap: 17, color: SOFT })}<g transform="translate(${(w - c.width) / 2} ${top})">${c.svg}${c.header ?? ''}</g><text x="16" y="${top + c.height + 16}" font-family="${FONT}" font-size="12" font-weight="bold">Legend</text><g transform="translate(16 ${top + c.height + 22})">${l.svg}</g></svg>`;
    const a = el('a', { href: URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })), download: `${d.id}.svg` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
}
export { NODE_KINDS };
