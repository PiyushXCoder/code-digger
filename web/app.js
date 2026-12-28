import { Marked } from '/vendor/marked.esm.js';
import { api, el, token, startId } from './net.js';
import { Figure, unpin } from './viewer.js';
import { esc } from './charts/common.js';
import { colourLines, colourBlocks } from './code.js';

const $ = (id) => document.getElementById(id), main = $('main');
const SECTIONS = ['Problem', 'How it works today', 'Proposal', 'What changes', 'Failure cases', 'Alternatives', 'Rollout', 'Open questions'];
let tree = { pages: [], diagrams: [], project: '' }, qs = { live: [], saved: [], status: {} }, figures = [], page = null, route = null, about = {}, online = true, replies = {};
const answers = new Map(); // answer boxes already on the page, so an update doesn't rebuild their charts

// Markdown: HTML in the text is shown, not run. Source links open a viewer.
const inlineEmbed = { name: 'diagram', level: 'block', start: (s) => s.match(/\{\{diagram:/)?.index, tokenizer(s) { const m = /^\{\{diagram:([^}\n]+)\}\}[ \t]*(?:\n+|$)/.exec(s); if (m) return { type: 'diagram', raw: m[0], id: m[1].trim() }; }, renderer: (t) => `<div data-diagram="${esc(t.id)}"></div>` };
const md = new Marked({ gfm: true, extensions: [inlineEmbed], renderer: {
  html: ({ text }) => esc(text),
  image: ({ text }) => esc(text),
  link({ href, tokens }) {
    const inner = this.parser.parseInline(tokens);
    if (href.startsWith('src:')) return `<a href="#" data-src="${esc(decodeURIComponent(href.slice(4)))}">${inner}</a>`;
    return /^(https?:|#)/i.test(href) ? `<a href="${esc(href)}"${href[0] === '#' ? '' : ' target="_blank" rel="noreferrer"'}>${inner}</a>` : inner;
  } } });
document.addEventListener('click', (e) => { const a = e.target.closest?.('[data-src]'); if (a) { e.preventDefault(); openSource(a.dataset.src); } });

// A click outside the code window closes it. The press must start outside too, so selecting text and letting go outside doesn't.
{
  const box = $('source'), outside = (e) => { const r = box.getBoundingClientRect(); return e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); }; let began = false;
  box.addEventListener('pointerdown', (e) => { began = outside(e); });
  box.addEventListener('click', (e) => { if (began && outside(e)) box.close(); began = false; });
}

async function openSource(link) {
  const box = $('source'), close = el('button', { onclick: () => box.close() }, 'Close');
  try {
    const s = await api('GET', 'source', { link }), pre = el('pre'), colour = await colourLines(s.lines, s.file);
    s.lines.forEach((l, i) => { const n = s.from + i, hit = s.line && n >= s.line && n <= s.end; pre.append(el('span', { className: hit ? 'hit' : '' }, el('span', { className: 'no' }, `${String(n).padStart(5)}  `), colour ? el('span', { innerHTML: colour[i] }) : l, hit ? (l ? '' : ' ') : '\n')); });
    box.replaceChildren(el('div', { className: 'head' }, el('b', {}, s.file + (s.line ? `:${s.line}` : '')), close), pre);
  } catch (e) { box.replaceChildren(el('div', { className: 'head' }, el('span', {}, `Can't show ${link}: ${e.message}`), close)); }
  if (!box.open) box.showModal(); box.querySelector('.hit')?.scrollIntoView({ block: 'center' });
}

// Requests. Anything asked while the server is away waits in the browser and is sent later.
const outKey = () => `digger-outbox:${location.port}`;
const outbox = () => { try { return JSON.parse(localStorage.getItem(outKey())) ?? []; } catch { return []; } };
const setOutbox = (v) => localStorage.setItem(outKey(), JSON.stringify(v));
async function request(r) {
  const full = { page: page?.name ?? null, clientId: crypto.randomUUID(), ...r };
  try { await api('POST', 'ask', full); } catch (e) { if (!e.offline) { alert(e.message); return false; } setOutbox([...outbox(), full]); }
  await loadQuestions(); return true;
}
async function flush() { for (const r of outbox()) { try { await api('POST', 'ask', r); } catch (e) { if (e.offline) return; } setOutbox(outbox().filter((x) => x.clientId !== r.clientId)); } }
const live = () => [...qs.live, ...outbox().map((r) => ({ ...r, id: r.clientId, state: 'unsent', thread: [] }))];

/** One sentence on where a request stands. */
function explain(r) {
  const cmd = () => ['Your request is saved. To resume, type ', el('code', {}, tree.command ?? '/code-digger'), ' in Claude Code in this project.'];
  if (!r) return online ? 'Asking Claude.' : el('span', {}, 'Claude is not listening. ', cmd());
  if (r.state === 'working') return Date.now() - Date.parse(r.touchedAt) > 60_000 ? `Still working: ${r.progress}. Claude may be waiting for approval in the terminal.` : `Working: ${r.progress}`;
  if (r.state === 'needs-reply') return 'Claude has a question for you.';
  if (r.state === 'failed') return `Failed: ${r.error}`;
  if (!online || r.state === 'unsent') return el('span', {}, 'Claude is not listening. ', cmd());
  if (!qs.status.listening) return el('span', {}, 'Claude is not listening, or is busy. ', cmd());
  const ahead = qs.live.filter((x) => x.state === 'working').length + qs.live.filter((x) => x.state === 'queued').findIndex((x) => x.id === r.id);
  return ahead > 0 ? `In the queue, ${ahead} ahead of you.` : 'In the queue, next.';
}
function qaBox(r) {
  const act = (name) => async () => { if (r.state === 'unsent') setOutbox(outbox().filter((x) => x.clientId !== r.id)); else await api('POST', name, { id: r.id }).catch((e) => alert(e.message)); loadQuestions(); };
  const quote = r.selection ? el('blockquote', {}, r.selection.length > 200 ? r.selection.slice(0, 200) + '…' : r.selection) : null;
  if (r.state) {
    const box = el('div', { className: 'qa', 'data-live': r.id }, el('div', { className: 'q' }, r.text ?? 'Drawing'), quote, (r.thread ?? []).map((t) => el('p', {}, el('b', {}, t.from === 'claude' ? 'Claude: ' : 'You: '), t.text)), el('div', { className: 'meta' }, explain(r)));
    if (r.state === 'needs-reply') { const t = el('textarea', { 'aria-label': 'Your reply', value: replies[r.id] ?? '', oninput: () => { replies[r.id] = t.value; } }); box.append(t, el('div', { className: 'acts' }, el('button', { onclick: async () => { await api('POST', 'reply', { id: r.id, text: t.value }).then(() => delete replies[r.id], (e) => alert(e.message)); loadQuestions(); } }, 'Reply'))); }
    const acts = el('div', { className: 'acts' }, r.state === 'failed' ? el('button', { onclick: act('retry') }, 'Retry') : null, r.state !== 'working' ? el('button', { onclick: act('cancel') }, 'Cancel') : null);
    if (acts.children.length) box.append(acts); return box;
  }
  const feats = [...new Set(tree.pages.map((p) => /^features\/([^/]+)/.exec(p.name)?.[1]).filter(Boolean))], here = /^features\/([^/]+)/.exec(page?.name ?? '')?.[1];
  const key = JSON.stringify([r, feats, page?.name]), old = answers.get(r.id); if (old?.key === key) return old.box;
  const body = el('div'); body.innerHTML = md.parse(r.body); colourBlocks(body);
  const f = el('select', { 'aria-label': 'Feature' }, feats.map((x) => el('option', { value: x, selected: x === here }, x))), s = el('select', { 'aria-label': 'Section' }, SECTIONS.map((x) => el('option', {}, x)));
  const add = el('span', { hidden: true }, f, ' ', s, ' ', el('button', { onclick: () => request({ kind: 'rfc-section', page: `features/${f.value}/rfc`, section: s.value, replyTo: r.id, text: `Add this answer to "${s.value}": ${r.question}` }) }, 'Add'));
  const box = el('div', { className: 'qa', 'data-answer': r.id }, el('div', { className: 'q' }, r.question), quote, body, r.stale?.length ? el('div', { className: 'meta' }, `May be out of date. Changed since: ${r.stale.join(', ')}`) : null,
    el('div', { className: 'acts' }, el('button', { className: 'link', onclick: () => ask({ diagram: r.diagram, node: r.node, replyTo: r.id, label: `follow-up to "${r.question}"` }) }, 'Follow up'), feats.length ? el('button', { className: 'link', onclick: () => { add.hidden = !add.hidden; } }, 'Add to RFC') : null, add, el('span', { className: 'meta' }, (r.date ?? '').slice(0, 10))));
  answers.set(r.id, { key, box, figures: mountFigures(box, /^features\/([^/]+)/.exec(r.page ?? '')?.[1], false) }); return box;
}
/** Put each question next to what it is about: under its chart, under its paragraph, or at the end. */
function placeQuestions() {
  if (document.activeElement?.closest?.('.qa textarea')) { figures.forEach((f) => f.showPending()); return showStatus(); }
  main.querySelectorAll('.qa').forEach((n) => n.remove()); $('more')?.remove(); figures = figures.filter((f) => f.node.isConnected);
  const rest = [], top = figures.slice();
  for (const r of [...qs.saved.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))), ...live()]) {
    const mine = r.page === (page?.name ?? null), fig = r.diagram && top.find((f) => f.key === r.diagram);
    if (r.kind === 'draw' && r.state && r.node && fig) continue;
    if (fig) { fig.node.parentNode.append(qaBox(r)); continue; }
    if (!mine) continue;
    const flat = (t) => t.replace(/\s+/g, ' ').trim(), want = r.selection && flat(r.selection), block = want && [...main.querySelectorAll('article > :not([data-diagram]):not(h1)')].find((b) => flat(b.textContent).includes(want));
    if (block) { let at = block; while (at.nextElementSibling?.classList.contains('qa')) at = at.nextElementSibling; at.after(qaBox(r)); } else rest.push(r);
  }
  if (rest.length) main.append(el('section', { id: 'more' }, el('h2', {}, 'Questions'), rest.map(qaBox)));
  [...figures, ...answerFigures()].forEach((f) => f.showPending()); showStatus();
}
async function loadQuestions() { try { qs = await api('GET', 'questions'); } catch (e) { if (!e.offline) throw e; } placeQuestions(); }
function showStatus() {
  const working = qs.live.find((r) => r.state === 'working');
  $('status').textContent = !online ? 'Claude is not listening. Questions are saved in this browser.' : working ? `Working: ${working.progress}` : qs.status.listening ? 'Claude is listening' : 'Claude is not listening. Questions are saved.';
}

// The ask panel
const ask = (a) => { about = a; panel(true); };
function panel(open) {
  const box = $('ask'), draft = box.querySelector('textarea')?.value ?? '';
  const head = el('button', { 'aria-expanded': String(open), onclick: () => panel(!open) }, open ? 'Ask Claude  ▾' : 'Ask Claude  ▴');
  if (!open) return box.replaceChildren(head, el('textarea', { value: draft, hidden: true }));
  const t = el('textarea', { 'aria-label': 'Your question', placeholder: 'What do you want to know?', value: draft }), what = about.selection ? `the text "${about.selection.length > 90 ? about.selection.slice(0, 90) + '…' : about.selection}"` : about.label ?? page?.title ?? 'this project';
  const send = async (e) => { e?.preventDefault(); if (!t.value.trim()) return t.focus(); const { label, ...a } = about; if (await request({ kind: 'question', text: t.value, ...a })) { about = {}; t.value = ''; panel(false); (main.querySelector('[data-live]:last-of-type') ?? $('more'))?.scrollIntoView({ block: 'nearest' }); } };
  t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(e); if (e.key === 'Escape') panel(false); });
  box.replaceChildren(head, el('form', { onsubmit: send }, el('div', { className: 'about' }, 'About ', what, ' ', Object.keys(about).length ? el('button', { type: 'button', className: 'link', onclick: () => ask({}) }, 'clear') : null), t, el('div', { className: 'row' }, el('span', { className: 'meta' }, 'Ctrl + Enter to send'), el('button', { type: 'submit' }, 'Ask')))); t.focus();
}
document.addEventListener('mouseup', (e) => {
  if (e.target.closest?.('#ask, #tip, figure, button, dialog')) return; const s = getSelection(), text = String(s).trim();
  if (text.length > 2 && main.contains(s.anchorNode)) { about = { selection: text.slice(0, 2000) }; const open = $('ask').querySelector('form'); if (open) { panel(true); } else $('ask').querySelector('button').textContent = 'Ask Claude about the selected text  ▴'; }
});

// Pages
const hooks = { ask, request, openSource, explain, requests: live, has: (k) => tree.diagrams.some((d) => d.key === k), onMove: () => { side(); placeQuestions(); },
  ancestors(key) { const up = [], seen = new Set([key]); for (let k = key; ;) { const p = tree.diagrams.find((d) => d.children.some((c) => childKey(d.key, c.child) === k)); if (!p || seen.has(p.key)) return up; seen.add(p.key); up.unshift(p); k = p.key; } } };
const childKey = (from, child) => { const f = from.includes('/') ? `${from.split('/')[0]}/${child}` : null; return f && hooks.has(f) ? f : child; };
function mountFigures(root, feature, numbered = true) {
  return [...root.querySelectorAll('[data-diagram]')].map((slot, i) => {
    const f = new Figure(slot.dataset.diagram, { feature, number: numbered ? i + 1 : `A${i + 1}`, hooks: numbered ? hooks : { ...hooks, onMove() {} } });
    if (numbered) figures.push(f); slot.append(f.node); f.load(); return f;
  });
}
const answerFigures = () => [...answers.values()].filter((a) => a.box.isConnected).flatMap((a) => a.figures);
async function show() {
  unpin(); const want = decodeURIComponent(location.hash.replace(/^#\/?/, '')) || 'overview', fresh = want !== route; route = want; figures = [];
  const article = el('article');
  if (want.startsWith('d/')) { page = { name: want, title: 'this diagram' }; article.innerHTML = `<div data-diagram="${esc(want.slice(2))}"></div>`; }
  else try {
    const p = await api('GET', 'page', { name: want }), feature = /^features\/([^/]+)\/(\w+)/.exec(want); if (route !== want) return;
    page = { ...p, title: p.meta.title ?? /^# +(.+)$/m.exec(p.body)?.[1] ?? want }; article.innerHTML = md.parse(p.body); colourBlocks(article);
    if (!article.querySelector('h1')) article.prepend(el('h1', {}, page.title));
    if (p.stale.length) article.querySelector('h1').after(el('div', { className: 'note' }, `May be out of date. Changed since it was written: ${p.stale.join(', ')}. To update it, ask Claude: `, el('code', {}, `/code-digger update ${want}`)));
    if (feature) {
      const have = new Set([...article.querySelectorAll('h2')].map((h) => h.textContent.trim().toLowerCase())), next = SECTIONS.find((s) => !have.has(s.toLowerCase())), rfc = `features/${feature[1]}/rfc`, exists = tree.pages.some((x) => x.name === rfc);
      if (feature[2] === 'index') article.append(el('p', {}, exists ? el('a', { href: `#/${rfc}` }, 'Read the RFC') : el('button', { onclick: () => request({ kind: 'rfc-section', page: want, section: 'Problem', text: 'Start the RFC with the Problem section' }) }, 'Start the RFC')));
      else if (next) article.append(el('p', {}, el('button', { onclick: () => request({ kind: 'rfc-section', section: next, text: `Draft the "${next}" section` }) }, `Draft the next section: ${next}`)));
    }
  } catch (e) { if (route !== want) return; page = { name: want, title: 'this project' }; article.append(el('h1', {}, tree.project || 'Code Digger'), el('p', {}, e.message), el('p', {}, 'In Claude Code, type ', el('code', {}, '/code-digger'), ' to write the overview.')); }
  article.querySelectorAll('table').forEach((t) => { const w = el('div', { style: 'overflow-x:auto' }); t.replaceWith(w); w.append(t); });
  main.replaceChildren(article); mountFigures(article, /^features\/([^/]+)/.exec(want)?.[1]); document.title = `${page.title} - ${tree.project}`;
  side(); if (fresh) { window.scrollTo(0, 0); about = {}; panel(false); } await loadQuestions();
}
function side() {
  const link = (href, text, sub) => el('li', { className: sub ? 'sub' : '' }, el('a', { href, 'aria-current': decodeURIComponent(location.hash || '#/overview') === href ? 'page' : null }, text));
  const heads = [...main.querySelectorAll('article h2, article h3')].map((h) => el('li', { className: h.tagName === 'H3' ? 'sub' : '' }, el('a', { href: '#', onclick: (e) => { e.preventDefault(); h.scrollIntoView(); } }, h.textContent)));
  const diagrams = [], listed = new Set(), add = (d, depth) => { if (listed.has(d.key)) return; listed.add(d.key); const li = link(`#/d/${d.key}`, d.title); li.style.paddingLeft = `${depth * 12}px`; diagrams.push(li); for (const c of d.children) { const k = tree.diagrams.find((x) => x.key === childKey(d.key, c.child)); if (k) add(k, depth + 1); } };
  tree.diagrams.filter((d) => !hooks.ancestors(d.key).length).forEach((d) => add(d, 0)); tree.diagrams.forEach((d) => add(d, 0));
  $('side').replaceChildren(...[heads.length ? [el('h2', {}, 'Contents'), el('ul', {}, heads)] : [], tree.pages.length ? [el('h2', {}, 'Pages'), el('ul', {}, tree.pages.map((p) => link(`#/${p.name}`, p.title, p.name.endsWith('/rfc'))))] : [], diagrams.length ? [el('h2', {}, 'Diagrams'), el('ul', {}, diagrams)] : []].flat());
}
async function filesChanged() {
  tree = await api('GET', 'tree'); const old = page && JSON.stringify([page.body, page.stale, page.meta]);
  const p = route.startsWith('d/') ? null : await api('GET', 'page', { name: route }).catch(() => null);
  if (p && JSON.stringify([p.body, p.stale, p.meta]) !== old) return show();
  side(); await Promise.all([...figures, ...answerFigures()].map((f) => f.refresh())); side(); await loadQuestions();
}
let chain = Promise.resolve(); const next = (fn) => { chain = chain.then(fn).catch((e) => { if (!e.offline) console.error(e); }); };
function connect() {
  const es = new EventSource(`/api/events?token=${token}`);
  es.onopen = () => { if (!online) { online = true; next(async () => { await flush(); await filesChanged(); }); } };
  es.addEventListener('files', () => next(filesChanged)); es.addEventListener('queue', () => next(loadQuestions));
  es.onerror = () => { online = false; placeQuestions(); };
}
// After a restart the page needs the new token, so reload once the server is back.
setInterval(async () => { if (online) return; try { if ((await (await fetch('/api/ping')).json()).startId !== startId) location.reload(); } catch {} }, 1500);
setInterval(() => { if (qs.live.some((r) => r.state === 'working')) placeQuestions(); }, 15_000);
window.addEventListener('hashchange', () => next(show));
next(async () => { tree = await api('GET', 'tree'); $('project').textContent = tree.project; panel(false); await flush(); await show(); connect(); });
