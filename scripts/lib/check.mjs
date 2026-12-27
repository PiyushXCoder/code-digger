import fs from 'node:fs';
import path from 'node:path';
import { TYPES, NODE_KINDS, FIELD_KINDS, BLOCK_KINDS, STATUSES, isBoundary } from '../../web/kinds.js';

export const digDir = (root) => path.join(root, 'docs', 'digger');
export const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = (v) => typeof v === 'string' && v.trim() !== '';

/** Resolve a project-relative path; null if it leaves the project, even through a symlink. */
export function inside(root, rel) {
  try {
    const base = fs.realpathSync(root), full = fs.realpathSync(path.resolve(base, rel));
    return full === base || full.startsWith(base + path.sep) ? full : null;
  } catch { return null; }
}

export function parseSource(s) {
  const m = /^(.+?)(?::(\d+)(?:-(\d+))?)?$/.exec(String(s));
  return { file: m[1], line: m[2] ? +m[2] : null, end: m[3] ? +m[3] : null };
}

export function sourceError(root, s) {
  if (!text(s)) return 'source link is empty';
  const { file, line, end } = parseSource(s);
  const full = path.isAbsolute(file) ? null : inside(root, file);
  if (!full || !fs.statSync(full).isFile()) return `source file not found: ${s}`;
  if (line === null) return null;
  const body = fs.readFileSync(full, 'utf8');
  const count = body.split('\n').length - (body.endsWith('\n') ? 1 : 0);
  if (line < 1 || line > count || (end !== null && (end < line || end > count))) return `source line not found: ${s} (file has ${count} lines)`;
  return null;
}

/** All diagrams by key: "containers", or "sso-login/containers" for a feature's own diagram. */
export function listDiagrams(root) {
  const base = digDir(root), out = {};
  const scan = (dir, prefix) => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.json')) out[prefix + f.slice(0, -5)] = path.join(dir, f);
  };
  scan(path.join(base, 'diagrams'), '');
  const feats = path.join(base, 'features');
  if (fs.existsSync(feats)) for (const f of fs.readdirSync(feats).sort()) scan(path.join(feats, f, 'diagrams'), f + '/');
  return out;
}

/** A bare id used inside a feature means that feature's diagram first, then the shared one. */
export function resolveDiagram(keys, id, feature) {
  if (feature && keys.includes(`${feature}/${id}`)) return `${feature}/${id}`;
  return keys.includes(id) ? id : null;
}

export function checkDiagram(d, { root, key, keys = [] }) {
  const errors = [], warnings = [], err = (m) => errors.push(m);
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { errors: ['not a JSON object'], warnings };
  const type = Object.hasOwn(TYPES, d.type) ? TYPES[d.type] : null;
  if (!type) err(`unknown type "${d.type}"; use one of: ${Object.keys(TYPES).join(', ')}`);
  if (!text(d.id) || !ID.test(d.id)) err('id must be lower-case words joined by dashes');
  else if (key && key.split('/').pop() !== d.id) err(`id "${d.id}" must match the file name`);
  for (const f of ['title', 'description', 'question']) if (!text(d[f])) err(`${f} is missing`);
  if (d.commit !== undefined && !/^[0-9a-f]{7,40}$/.test(d.commit)) err('commit must be a git hash');
  const feature = key?.includes('/') ? key.split('/')[0] : null;

  const source = (o, where, needed = true) => {
    if (o.source !== undefined && !Array.isArray(o.source)) return err(`${where}: source must be a list`);
    for (const s of o.source ?? []) { const e = sourceError(root, s); if (e) err(`${where}: ${e}`); }
    if (needed && !o.source?.length && o.unverified !== true) err(`${where}: add a source link, or set "unverified": true`);
    if (o.status !== undefined && !Object.hasOwn(STATUSES, o.status)) err(`${where}: status must be new, changed or removed`);
  };
  const items = (list, what, kinds) => {
    const ids = new Set();
    if (!Array.isArray(list) || !list.length) { err(`${what}s are missing`); return ids; }
    list.forEach((n, i) => {
      const where = `${what} "${n?.id ?? i + 1}"`;
      if (!n || !text(n.id)) return err(`${where}: id is missing`);
      if (ids.has(n.id)) err(`${where}: duplicate id`);
      ids.add(n.id);
      if (!text(n.label)) err(`${where}: label is missing`);
      if (!kinds.includes(n.kind)) err(`${where}: kind "${n.kind}" is not used in ${d.type}; use one of: ${kinds.join(', ')}`);
      const needs = NODE_KINDS[n.kind]?.needsSource !== false;
      if (needs && !text(n.description)) err(`${where}: description is missing`);
      source(n, where, needs);
      if (n.child !== undefined && !resolveDiagram(keys, n.child, feature)) err(`${where}: child diagram "${n.child}" does not exist`);
    });
    return ids;
  };

  if (type?.renderer === 'graph') {
    const ids = items(d.nodes, 'node', type.kinds);
    const nodes = Array.isArray(d.nodes) ? d.nodes.filter(Boolean) : [], byId = new Map(nodes.map((n) => [n.id, n]));
    for (const n of nodes) {
      if (n.parent !== undefined && !isBoundary(byId.get(n.parent)?.kind)) err(`node "${n.id}": parent "${n.parent}" is not a boundary in this diagram`);
      for (let p = n, seen = new Set(); p; p = byId.get(p.parent)) { if (seen.has(p.id)) { err(`node "${n.id}": boundaries contain each other`); break; } seen.add(p.id); }
      if (n.members !== undefined && !(Array.isArray(n.members) && n.members.every(text))) err(`node "${n.id}": members must be a list of text`);
    }
    const boxes = nodes.filter((n) => !isBoundary(n.kind)).length;
    if (boxes > 12) warnings.push(`${boxes} boxes; aim for 12 or fewer, or move detail down a level`);
    if (!Array.isArray(d.edges)) err('edges are missing (use [] if there are none)');
    else d.edges.forEach((e, i) => {
      const where = `edge ${i + 1} (${e?.from} -> ${e?.to})`;
      if (!e) return err(`${where}: empty`);
      if (!text(e.label)) err(`${where}: label is missing`);
      for (const end of ['from', 'to']) if (!ids.has(e[end])) err(`${where}: unknown node "${e[end]}"`);
      source(e, where);
    });
  } else if (type?.renderer === 'sequence') {
    const ids = items(d.participants, 'participant', type.kinds);
    let count = 0;
    const walk = (steps, at) => {
      if (!Array.isArray(steps) || !steps.length) return err(`${at}: steps are missing`);
      steps.forEach((s, i) => {
        const where = `${at} step ${i + 1}`;
        if (!s || typeof s !== 'object') return err(`${where}: empty`);
        if (s.block !== undefined) {
          if (!Object.hasOwn(BLOCK_KINDS, s.block)) err(`${where}: block must be one of: ${Object.keys(BLOCK_KINDS).join(', ')}`);
          if (!text(s.label)) err(`${where}: label is missing`);
          walk(s.steps, where);
          for (const e of s.else ?? []) { if (!text(e.label)) err(`${where}: else label is missing`); walk(e.steps, `${where} else`); }
          return;
        }
        count++;
        if (!text(s.label)) err(`${where}: label is missing`);
        for (const end of ['from', 'to']) if (!ids.has(s[end])) err(`${where}: unknown participant "${s[end]}"`);
        if (!['call', 'reply', 'async', undefined].includes(s.kind)) err(`${where}: kind must be call, reply or async`);
        source(s, where, s.kind !== 'reply');
      });
    };
    walk(d.steps, 'sequence');
    if (count > 25) warnings.push(`${count} steps; aim for 25 or fewer`);
  } else if (type?.renderer === 'layout') {
    items(d.fields, 'field', type.kinds);
    if (!['bits', 'bytes'].includes(d.unit)) err('unit must be bits or bytes');
    if (!Number.isInteger(d.rowSize) || d.rowSize < 1 || d.rowSize > 64) err('rowSize must be a whole number from 1 to 64');
    let at = 0;
    for (const f of (Array.isArray(d.fields) ? d.fields : []).filter(Boolean)) {
      const where = `field "${f.id}"`, variable = f.size === null;
      if (variable ? !text(f.sizeLabel) : !(Number.isInteger(f.size) && f.size > 0)) err(`${where}: size must be a whole number, or null with a sizeLabel`);
      if (f.offset !== undefined) {
        if (!Number.isInteger(f.offset) || f.offset < 0) err(`${where}: offset must be a whole number`);
        else if (at === null) err(`${where}: offset can't be known after a variable-length field`);
        else if (f.offset < at) err(`${where}: overlaps the field before it (starts at ${f.offset}, previous ends at ${at})`);
        else if (f.offset > at) err(`${where}: unexplained gap from ${at} to ${f.offset}; add a "reserved" field`);
      }
      at = variable || at === null ? null : at + (f.size || 0);
    }
    if (d.totalSize !== undefined && at !== null && at !== d.totalSize) err(`fields add up to ${at}, but totalSize is ${d.totalSize}`);
  }
  return { errors, warnings };
}

export const sourceLinks = (md) => [...md.matchAll(/\]\(src:([^)\s]+)\)/g)].map((m) => { try { return decodeURIComponent(m[1]); } catch { return m[1]; } });
export const embeds = (md) => [...md.matchAll(/\{\{diagram:([^}]+)\}\}/g)].map((m) => m[1].trim());

export function checkMarkdown(md, { root, keys = [], feature }) {
  const errors = md.trim() ? [] : ['the text is empty'];
  for (const s of sourceLinks(md)) { const e = sourceError(root, s); if (e) errors.push(e); }
  for (const id of embeds(md)) if (!resolveDiagram(keys, id, feature)) errors.push(`diagram "${id}" does not exist`);
  return { errors, warnings: [] };
}

export function listMarkdown(root) {
  const base = digDir(root), out = [];
  const walk = (dir) => { if (fs.existsSync(dir)) for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.md')) out.push(p);
  } };
  walk(base);
  return out.sort();
}

// A saved answer belongs to the page it was asked on.
export const featureOf = (root, file) => /^features\/([^/]+)\//.exec(path.relative(digDir(root), file).split(path.sep).join('/'))?.[1]
  ?? /^page: "features\/([^/"]+)/m.exec(fs.readFileSync(file, 'utf8').slice(0, 9000))?.[1];

export function checkDiagramFile(root, key) {
  const all = listDiagrams(root), file = all[key];
  if (!file) return { errors: [`diagram "${key}" does not exist`], warnings: [] };
  let d;
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { errors: [`not valid JSON: ${e.message}`], warnings: [] }; }
  return checkDiagram(d, { root, key, keys: Object.keys(all) });
}

/** Check everything, or only the given files. */
export function checkAll(root, only) {
  const wanted = only?.length ? new Set(only.map((f) => path.resolve(f))) : null;
  const all = listDiagrams(root), keys = Object.keys(all), out = [];
  for (const [key, file] of Object.entries(all)) if (!wanted || wanted.delete(file)) out.push({ file, ...checkDiagramFile(root, key) });
  for (const file of listMarkdown(root)) if (!wanted || wanted.delete(file)) out.push({ file, ...checkMarkdown(fs.readFileSync(file, 'utf8'), { root, keys, feature: featureOf(root, file) }) });
  for (const file of wanted ?? []) out.push({ file, errors: ['not a diagram or Markdown file under docs/digger/'], warnings: [] });
  return out;
}

/** Each claim beside the code it cites, to read through: a link can exist and still be wrong. */
export function listClaims(root, only) {
  const wanted = only?.length ? new Set(only.map((f) => path.resolve(f))) : null, out = [];
  const code = (s) => {
    const { file, line, end } = parseSource(s), full = inside(root, file); if (!full || !line) return [];
    const all = fs.readFileSync(full, 'utf8').split('\n').slice(line - 1, end ?? line).map((l) => l.trimEnd().slice(0, 140));
    return all.length > 12 ? [...all.slice(0, 12), `... ${all.length - 12} more lines`] : all;
  };
  for (const file of Object.values(listDiagrams(root))) {
    if (wanted && !wanted.has(file)) continue;
    let d; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
    const visit = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(visit); for (const s of Array.isArray(o.source) ? o.source : []) out.push({ file, claim: o.from ? `${o.from} -> ${o.to}: ${o.label}` : `${o.label}`, unverified: o.unverified === true, source: s, code: code(s) }); for (const v of Object.values(o)) visit(v); };
    visit(d);
  }
  for (const file of listMarkdown(root)) if (!wanted || wanted.has(file)) for (const m of fs.readFileSync(file, 'utf8').matchAll(/\[([^\]]+)\]\(src:([^)\s]+)\)/g)) out.push({ file, claim: m[1], source: m[2], code: code(m[2]) });
  return out;
}
