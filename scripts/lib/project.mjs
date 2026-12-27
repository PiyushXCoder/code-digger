import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { digDir, inside, sourceLinks, parseSource } from './check.mjs';

export function findRoot(start = process.cwd()) {
  const real = fs.realpathSync(start);
  try { return execFileSync('git', ['-C', real, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || real; }
  catch { return real; }
}
export const hash = (root) => crypto.createHash('sha256').update(root).digest('hex');
export function stateDir(root) {
  const base = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(base, 'code-digger', `${path.basename(root).replace(/[^\w.-]/g, '_')}-${hash(root).slice(0, 10)}`);
}
export const serverFile = (root) => path.join(stateDir(root), 'server.json');
export const readServer = (root) => { try { return JSON.parse(fs.readFileSync(serverFile(root), 'utf8')); } catch { return null; } };

const FRONT = /^---\n([\s\S]*?)\n---\n?/;
export function parseFront(md) {
  const m = FRONT.exec(md), meta = {};
  if (!m) return { meta, body: md };
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':'); if (i < 1) continue;
    const v = line.slice(i + 1).trim();
    try { meta[line.slice(0, i).trim()] = JSON.parse(v); } catch { meta[line.slice(0, i).trim()] = v; }
  }
  return { meta, body: md.slice(m[0].length) };
}
export const front = (meta) => `---\n${Object.entries(meta).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n\n`;

export function diagramSources(d) {
  const out = [], add = (o) => { if (Array.isArray(o?.source)) out.push(...o.source); };
  for (const k of ['nodes', 'edges', 'participants', 'fields']) for (const o of Array.isArray(d?.[k]) ? d[k] : []) add(o);
  const walk = (steps) => { for (const s of Array.isArray(steps) ? steps : []) { add(s); walk(s?.steps); for (const e of s?.else ?? []) walk(e.steps); } };
  walk(d?.steps);
  return out;
}
/** Source files that changed since the commit, including uncommitted edits. */
export function staleFiles(root, commit, sources) {
  if (!/^[0-9a-f]{7,40}$/.test(commit ?? '')) return [];
  const files = [...new Set(sources.map((s) => parseSource(s).file))].filter((f) => !path.isAbsolute(f));
  if (!files.length) return [];
  try { return execFileSync('git', ['-C', root, 'diff', '--name-only', '--relative', commit, '--', ...files.map((f) => `:(literal)${f}`)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean); }
  catch { return []; }
}
export function headCommit(root) {
  try { return execFileSync('git', ['-C', root, 'rev-parse', '--short=10', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; }
}
export const markdownStale = (root, md) => { const { meta, body } = parseFront(md); return staleFiles(root, meta.commit, sourceLinks(body)); };

const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'question';
export function saveAnswer(root, r, body) {
  const dir = path.join(digDir(root), 'questions'); fs.mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10), stem = `${day}-${slug(r.text)}`;
  let name = stem; for (let i = 2; fs.existsSync(path.join(dir, name + '.md')); i++) name = `${stem}-${i}`;
  const { id: _, ...ask } = { id: null, question: r.text, page: r.page, diagram: r.diagram, node: r.node, section: r.section, selection: r.selection, replyTo: r.replyTo };
  fs.writeFileSync(path.join(dir, name + '.md'), front({ ...ask, date: new Date().toISOString(), commit: headCommit(root) }) + body.trim() + '\n');
  return name;
}
export function listAnswers(root) {
  const dir = path.join(digDir(root), 'questions');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const md = fs.readFileSync(path.join(dir, f), 'utf8'), { meta, body } = parseFront(md);
    return { ...meta, id: f.slice(0, -3), body, stale: markdownStale(root, md) };
  });
}

export const RFC_SECTIONS = ['Problem', 'How it works today', 'Proposal', 'What changes', 'Failure cases', 'Alternatives', 'Rollout', 'Open questions'];
/** Split on "## " headings, ignoring those inside code fences. Joining the parts gives back the same text. */
export function splitSections(md) {
  const parts = [{ name: null, text: '' }]; let fence = null;
  for (const line of md.split(/(?<=\n)/)) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (f) { if (!fence) fence = f; else if (f[0] === fence[0] && f.length >= fence.length) fence = null; }
    const h = !fence && !f && /^## +(.+?)\s*$/.exec(line);
    if (h) parts.push({ name: h[1], text: line }); else parts.at(-1).text += line;
  }
  return parts;
}
/** Add or replace one section and leave every other byte alone, so edits made elsewhere survive. */
export function putSection(md, name, body, { replace = false } = {}) {
  const parts = splitSections(md), same = (a, b) => a?.toLowerCase() === b.toLowerCase();
  const at = parts.findIndex((p) => same(p.name, name)), block = `## ${name}\n\n${body.trim()}\n`;
  if (at > 0) {
    if (!replace) throw new Error(`section "${name}" already exists; read it first, then use --replace`);
    parts[at].text = block + (at < parts.length - 1 ? '\n' : '');
  } else {
    const rank = (n) => RFC_SECTIONS.findIndex((s) => same(n, s)), mine = rank(name);
    let i = mine < 0 ? parts.length : parts.findIndex((p, j) => j > 0 && rank(p.name) > mine);
    if (i < 0) i = parts.length;
    const before = parts[i - 1];
    if (before.text && !before.text.endsWith('\n\n')) before.text += before.text.endsWith('\n') ? '\n' : '\n\n';
    parts.splice(i, 0, { name, text: block + (i < parts.length ? '\n' : '') });
  }
  return parts.map((p) => p.text).join('');
}
export { inside };
