#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { checkAll, listClaims, checkMarkdown, listDiagrams, digDir, ID } from './lib/check.mjs';
import { findRoot, readServer, headCommit, front, putSection, RFC_SECTIONS } from './lib/project.mjs';
import { socketAlive } from './lib/doorbell.mjs';

const HELP = `digger <command> [--project <dir>]

  serve [--takeover]            run the page and the queue (keep it in the background)
  status                        print the address and who is listening
  hello                         confirm that the startup message arrived
  wait-hello [--timeout 60]     exit 0 once confirmed, 1 if it never arrives
  watch                         fallback for the Monitor tool: one line when work is waiting
  take                          claim the oldest request as JSON, or print "empty"
  progress <id> "text"          update the page
  answer <id> --file a.md       publish a written answer
  answer <id> --diagram <id>    publish a drawing
  answer <id> --done            finish an rfc-section request
  ask-back <id> "text"          ask the user something on the page
  fail <id> "reason"            give up, with a reason
  check [files...] [--sources]  check diagrams and Markdown under docs/digger/;
                                --sources also prints each claim beside its code line
  rfc-section <feature> --section "Problem" --file s.md [--replace] [--title "..."]
  stop                          stop the server`;

const { values: o, positionals: [cmd, ...args] } = parseArgs({ allowPositionals: true, options: {
  project: { type: 'string' }, takeover: { type: 'boolean' }, timeout: { type: 'string' }, file: { type: 'string' }, diagram: { type: 'string' },
  section: { type: 'string' }, title: { type: 'string' }, replace: { type: 'boolean' }, done: { type: 'boolean' }, sources: { type: 'boolean' }, port: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
const die = (m, code = 1) => { console.error(m); process.exit(code); };
const sleep = (n) => new Promise((r) => setTimeout(r, n));
if (o.help || !cmd) { console.log(HELP); process.exit(cmd || o.help ? 0 : 1); }
if (o.project && !fs.existsSync(o.project)) die(`no such folder: ${o.project}`);
const root = o.project ? fs.realpathSync(o.project) : findRoot();

async function call(method, name, body, server = readServer(root)) {
  if (!server) throw Object.assign(new Error('the server is not running; start it with: digger serve'), { down: true });
  let res;
  try { res = await fetch(`${server.url}cli/${name}`, { method, headers: { 'x-digger-cli': server.cliToken, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined, signal: AbortSignal.timeout(10_000) }); }
  catch { throw Object.assign(new Error('the server is not answering'), { down: true }); }
  const v = await res.json();
  if (!res.ok) throw new Error(v.error);
  return v;
}
const need = (v, what) => v?.trim() ? v : die(`missing ${what}\n\n${HELP}`);
const read = () => { try { return fs.readFileSync(need(o.file, '--file'), 'utf8'); } catch (e) { die(e.message); } };

const commands = {
  async serve() {
    const old = readServer(root);
    const alive = old && await call('GET', 'status', null, old).then(() => true, () => false);
    if (alive) {
      const mine = old.socket && old.socket === process.env.CLAUDE_CODE_MESSAGING_SOCKET;
      if (mine && !o.takeover) return console.log(`Already running: ${old.url}`);
      if (!mine && !o.takeover && await socketAlive(old.socket)) die(`Another open Claude session is already serving this project at ${old.url}\nUse it there, or take over with: digger serve --takeover`, 3);
      await call('POST', 'stop', {}, old).catch(() => {}); await sleep(700);
    }
    const { startServer } = await import('./lib/server.mjs');
    const { url } = await startServer(root, { port: o.port ? +o.port : undefined });
    console.log(`Code Digger: ${url}\nProject: ${root}`);
  },
  async status() {
    for (let i = 0; ; i++) try { const s = await call('GET', 'status'); return console.log(JSON.stringify({ url: readServer(root).url, listening: s.listening, doorbell: s.doorbell, queued: s.queued, working: s.working })); }
    catch (e) { if (i >= 10) throw e; await sleep(300); }
  },
  async hello() { await call('POST', 'hello'); console.log('Confirmed. The page can reach this session.'); },
  async 'wait-hello'() {
    const until = Date.now() + 1000 * (Number(o.timeout) || 60);
    while (Date.now() < until) { if ((await call('GET', 'status').catch(() => ({}))).confirmed) return console.log('confirmed'); await sleep(500); }
    console.log('not confirmed: the startup message did not arrive; use the Monitor fallback'); process.exitCode = 1;
  },
  async watch() {
    for (let first = true, misses = 0; ; first = false, await sleep(1000)) {
      try { const r = await call('POST', 'watch', { first }); misses = 0; if (r.line) console.log(r.line); if (r.end) return; }
      catch (e) { if (++misses >= 5) { console.log(`server-down: ${e.message}`); return; } }
    }
  },
  async take() { const r = await call('POST', 'take'); console.log(r.empty ? 'empty' : JSON.stringify(r, null, 2)); },
  async progress() { await call('POST', 'progress', { id: need(args[0], 'id'), text: need(args[1], 'text') }); },
  async 'ask-back'() { await call('POST', 'ask-back', { id: need(args[0], 'id'), text: need(args[1], 'text') }); console.log('Asked. The request returns to the queue when they reply.'); },
  async fail() { await call('POST', 'fail', { id: need(args[0], 'id'), text: need(args[1], 'reason') }); },
  async answer() {
    const id = need(args[0], 'id');
    const r = await call('POST', 'answer', o.diagram ? { id, diagram: o.diagram } : o.done ? { id, done: true } : { id, body: read() });
    console.log(r.ignored ? `Ignored: ${id} is already ${r.state}.` : 'Published.');
  },
  check() {
    const results = checkAll(root, args); let bad = 0;
    for (const r of results) {
      const name = path.relative(root, r.file); bad += r.errors.length;
      for (const e of r.errors) console.log(`error  ${name}: ${e}`);
      for (const w of r.warnings) console.log(`warn   ${name}: ${w}`);
    }
    if (o.sources) for (const c of listClaims(root, args)) console.log(`${c.claim}${c.unverified ? '  (unverified)' : ''}\n    ${c.source}\n${(c.code.length ? c.code : ['(whole file)']).map((l) => `      | ${l}`).join('\n')}`);
    console.log(`${results.length} files checked, ${bad} errors`); process.exitCode = bad ? 1 : 0;
  },
  'rfc-section'() {
    const feature = need(args[0], 'feature'), section = need(o.section, '--section'), body = read();
    if (!ID.test(feature)) die('feature must be lower-case words joined by dashes');
    if (/[\n#]/.test(section)) die('section must be a plain heading');
    if (/^#{1,2} /m.test(body.replace(/^( {0,3})(`{3,}|~{3,})[\s\S]*?^\1?\2.*$/gm, ''))) die('use ### or lower for headings inside a section');
    const { errors } = checkMarkdown(body, { root, keys: Object.keys(listDiagrams(root)), feature });
    if (errors.length) die(errors.join('\n'));
    const file = path.join(digDir(root), 'features', feature, 'rfc.md');
    const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : front({ title: `RFC: ${o.title ?? feature}`, commit: headCommit(root) }) + `# RFC: ${o.title ?? feature}\n\n`;
    const next = putSection(old, section, body, { replace: o.replace });
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, next);
    const have = RFC_SECTIONS.filter((s) => new RegExp(`^## +${s}\\s*$`, 'mi').test(next));
    console.log(`Wrote "${section}" to ${path.relative(root, file)}. Sections so far: ${have.join(', ')}`);
  },
  async stop() { await call('POST', 'stop'); console.log('Stopped.'); },
};
if (!Object.hasOwn(commands, cmd)) die(`unknown command "${cmd}"\n\n${HELP}`);
try { await commands[cmd](); } catch (e) { die(e.message); }
