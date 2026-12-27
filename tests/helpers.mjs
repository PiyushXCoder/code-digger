import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net';
import { spawn, execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url';
export const REPO = fileURLToPath(new URL('..', import.meta.url)), CLI = path.join(REPO, 'scripts/digger.mjs');
export const sleep = (n) => new Promise((r) => setTimeout(r, n));
export async function until(fn, what, limit = 8000) { const end = Date.now() + limit; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out: ' + what); await sleep(80); } }
/** A copy of the banking example with its own cache, and an optional fake Claude inbox. */
export async function project({ inbox = false, env = {} } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'digger-'))), root = path.join(dir, 'bank'), received = [], procs = [];
  fs.cpSync(path.join(REPO, 'examples/banking'), root, { recursive: true });
  const e = { ...process.env, XDG_CACHE_HOME: path.join(dir, 'cache'), ...env }; delete e.CLAUDE_CODE_MESSAGING_SOCKET; delete e.CLAUDE_CODE_MESSAGING_TOKEN;
  let srv; const openInbox = (name = 'inbox') => new Promise((ok) => { const p = path.join(dir, name); srv = net.createServer((c) => { let s = ''; c.on('data', (d) => (s += d)); c.on('end', () => { for (const l of s.split('\n').filter(Boolean)) received.push(JSON.parse(l)); }); c.on('error', () => {}); }).listen(p, () => { e.CLAUDE_CODE_MESSAGING_SOCKET = p; e.CLAUDE_CODE_MESSAGING_TOKEN = 'secret-session-token'; ok(srv); }); });
  if (inbox) await openInbox();
  const run = (...a) => new Promise((ok) => execFile('node', [CLI, ...a, '--project', root], { env: e }, (err, out, errOut) => ok({ code: err ? err.code : 0, out: out.trim(), err: errOut.trim() })));
  const serve = async (...a) => { const p = spawn('node', [CLI, 'serve', '--project', root, ...a], { env: e }); procs.push(p); p.log = ''; p.stdout.on('data', (d) => (p.log += d)); p.stderr.on('data', (d) => (p.log += d)); await until(() => /http:\S+/.test(p.log) || p.exitCode !== null, 'server start'); p.url = /http:\S+/.exec(p.log)?.[0]; return p; };
  const start = (...a) => { const p = spawn('node', [CLI, ...a, '--project', root], { env: e }); procs.push(p); p.log = ''; p.stdout.on('data', (d) => (p.log += d)); return p; };
  const pageApi = async (url) => { const t = /digger-token" content="(\w+)"/.exec(await (await fetch(url)).text())[1]; return async (method, name, body) => { const r = await fetch(`${url}api/${name}`, { method, headers: { 'x-digger-token': t }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; }; };
  const write = (name, text) => { const p = path.join(dir, name); fs.writeFileSync(p, text); return p; };
  return { dir, root, env: e, received, run, serve, start, pageApi, write, openInbox, closeInbox: () => new Promise((r) => srv.close(r)), messages: () => received.filter((m) => m.type === 'user').map((m) => m.message.content),
    async end() { for (const p of procs) p.kill('SIGKILL'); srv?.close(); await sleep(50); fs.rmSync(dir, { recursive: true, force: true }); } };
}
