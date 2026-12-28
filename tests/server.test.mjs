import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { project, until, sleep, CLI } from './helpers.mjs'; import { hash } from '../scripts/lib/project.mjs';
const with_ = (name, opts, fn) => test(name, async () => { const p = await project(opts); try { await fn(p); } finally { await p.end(); } });
const raw = (url, path, headers = {}, method = 'GET') => new Promise((ok) => { const u = new URL(url); const r = http.request({ host: '127.0.0.1', port: u.port, path, method, headers: { host: u.host, ...headers } }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => ok({ status: res.statusCode, body: b, headers: res.headers })); }); r.end(); });
const take = async (p) => { const r = await p.run('take'); return r.out === 'empty' ? null : JSON.parse(r.out); };

with_('rejects wrong hosts, origins, tokens and paths', {}, async (p) => {
  const s = await p.serve(), page = (await raw(s.url, '/')).body, t = /digger-token" content="(\w+)"/.exec(page)[1], ok = { 'x-digger-token': t };
  assert.equal((await raw(s.url, '/api/tree', ok)).status, 200);
  assert.equal((await raw(s.url, '/', { host: 'evil.example' })).status, 403);
  assert.equal((await raw(s.url, '/api/tree', { ...ok, origin: 'http://evil.example' })).status, 403);
  assert.equal((await raw(s.url, '/api/tree')).status, 403); assert.equal((await raw(s.url, '/api/tree', { 'x-digger-token': 'x'.repeat(48) })).status, 403);
  assert.equal((await raw(s.url, '/cli/status', { 'x-digger-cli': t })).status, 403);
  for (const x of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/vendor/../../package.json', '/%00', '/%']) assert.notEqual((await raw(s.url, x)).status, 200, x);
  fs.writeFileSync(path.join(p.root, '.env'), 'SECRET=1'); fs.symlinkSync('/etc/hostname', path.join(p.root, 'link'));
  for (const x of ['../../etc/passwd', '/etc/passwd', '.env', 'link', '.']) assert.notEqual((await raw(s.url, '/api/source?link=' + encodeURIComponent(x), ok)).status, 200, x);
  for (const x of ['../../x', 'features/../../x/rfc', 'constructor']) assert.equal((await raw(s.url, '/api/page?name=' + encodeURIComponent(x), ok)).status, 404);
  assert.match((await raw(s.url, '/')).headers['content-security-policy'], /default-src 'self'/);
  const state = fs.statSync(path.join(p.dir, 'cache/code-digger', fs.readdirSync(path.join(p.dir, 'cache/code-digger'))[0], 'server.json')); assert.equal(state.mode & 0o77, 0);
});
with_('rings the session once, and only after it confirmed', { inbox: true }, async (p) => {
  const s = await p.serve(), api = await p.pageApi(s.url);
  await until(() => p.messages().length === 1, 'startup ring'); assert.match(p.messages()[0], /ring 1.*hello --project/); assert.deepEqual(p.received[0], { type: 'auth', token: 'secret-session-token' });
  await api('POST', 'ask', { text: 'early' }); await sleep(1600); assert.equal(p.messages().length, 1); assert.equal((await api('GET', 'status')).body.listening, false);
  assert.equal((await p.run('hello')).code, 0); assert.equal((await p.run('wait-hello', '--timeout', '2')).out, 'confirmed');
  for (const text of ['two', 'three $(touch /tmp/x) `id`']) await api('POST', 'ask', { text });
  await until(() => p.messages().length === 2, 'waiting ring'); await sleep(1600); assert.equal(p.messages().length, 2, 'one ring for several questions');
  assert.doesNotMatch(p.messages()[1], /touch|early/); assert.equal((await api('GET', 'status')).body.listening, true);
  const got = []; for (let r; (r = await take(p)); ) { got.push(r.text); await p.run('answer', r.id, '--file', p.write('a.md', 'Because.')); }
  assert.deepEqual(got, ['early', 'two', 'three $(touch /tmp/x) `id`']);
  for (const f of fs.readdirSync(p.dir, { recursive: true })) { const x = path.join(p.dir, f); if (fs.statSync(x, { throwIfNoEntry: false })?.isFile()) assert.ok(!fs.readFileSync(x).includes('secret-session-token'), x); }
  assert.ok(!s.log.includes('secret-session-token')); assert.ok(!(await raw(s.url, '/')).body.includes('secret-session-token'));
});
with_('wait-hello reports when the message never arrives', { inbox: true }, async (p) => { await p.serve(); const r = await p.run('wait-hello', '--timeout', '1'); assert.equal(r.code, 1); assert.match(r.out, /Monitor/); });
with_('watch works without the socket, and across a gap', {}, async (p) => {
  const s = await p.serve(), api = await p.pageApi(s.url); await api('POST', 'ask', { text: 'before the watch' });
  const w = p.start('watch'); await until(() => /waiting 1/.test(w.log), 'first line'); await sleep(1500); assert.equal(w.log.trim().split('\n').length, 1); assert.equal((await api('GET', 'status')).body.doorbell, 'monitor');
  const a = await take(p); await p.run('answer', a.id, '--file', p.write('a.md', 'ok')); w.kill(); await api('POST', 'ask', { text: 'in the gap' });
  const w2 = p.start('watch'); await until(() => /waiting 1/.test(w2.log), 'line after restart'); assert.equal((await take(p)).text, 'in the gap'); s.kill('SIGKILL'); await until(() => /server-down/.test(w2.log), 'server-down', 12000);
});
with_('watch stops when nobody uses the page', { env: { DIGGER_IDLE_MS: '1500' } }, async (p) => { await p.serve(); const w = p.start('watch'); await until(() => w.exitCode !== null, 'exit'); assert.match(w.log, /^idle$/m); });
with_('questions survive a killed server, and the first answer wins', {}, async (p) => {
  const s = await p.serve(), api = await p.pageApi(s.url); await api('POST', 'ask', { text: 'one' }); await api('POST', 'ask', { text: 'two' });
  const one = await take(p); assert.equal(one.state, 'working'); s.kill('SIGKILL'); await sleep(200); assert.match((await p.run('take')).err, /not answering/);
  const s2 = await p.serve(); assert.equal(s2.url, s.url, 'same address after a restart'); const again = await take(p); assert.equal(again.id, one.id);
  assert.equal((await p.run('answer', one.id, '--file', p.write('a.md', 'first'))).out, 'Published.'); assert.match((await p.run('answer', one.id, '--file', p.write('a.md', 'second'))).out, /Ignored/);
  const saved = fs.readdirSync(path.join(p.root, 'docs/digger/questions')); assert.equal(saved.length, 1); assert.equal((await take(p)).text, 'two');
});
with_('stalled work returns to the queue once, then fails', { env: { DIGGER_STALL_MS: '900' } }, async (p) => {
  const s = await p.serve(), api = await p.pageApi(s.url); await api('POST', 'ask', { text: 'x' }); const id = (await take(p)).id, state = async () => (await api('GET', 'questions')).body.live[0].state;
  await until(async () => (await state()) === 'queued', 'requeue'); assert.equal((await take(p)).attempt, 2); await until(async () => (await state()) === 'failed', 'failure'); assert.equal(await take(p), null);
  await api('POST', 'retry', { id }); assert.equal((await take(p)).id, id);
});
with_('a second live session is refused unless it takes over; a dead one is replaced', { inbox: true }, async (p) => {
  const s = await p.serve(); assert.match((await p.run('serve')).out, /Already running/); const api = await p.pageApi(s.url); await api('POST', 'ask', { text: 'carry me over' });
  const first = p.env.CLAUDE_CODE_MESSAGING_SOCKET; await p.openInbox('second'); const r = await p.run('serve'); assert.equal(r.code, 3); assert.match(r.err, /--takeover/);
  const s2 = await p.serve('--takeover'); assert.ok(s2.url); await until(() => s.exitCode !== null, 'old server stops'); assert.equal((await take(p)).text, 'carry me over');
  await p.closeInbox(); assert.ok(first); await p.openInbox('third'); const s3 = await p.serve(); assert.ok(s3.url, s3.log); assert.equal((await take(p)).text, 'carry me over');
});
with_('answers are checked, and conversations carry over', {}, async (p) => {
  const s = await p.serve(), api = await p.pageApi(s.url); await api('POST', 'ask', { text: 'Why three tries?', diagram: 'containers', node: 'backend', page: 'overview' });
  const q = await take(p); assert.equal(q.box.label, 'Backend'); assert.match(q.note, /not as approval/);
  assert.match((await p.run('answer', q.id, '--file', p.write('a.md', '[x](src:nope.js:1)'))).err, /not found/); assert.equal((await p.run('progress', q.id, 'Reading transfers')).code, 0);
  assert.equal((await p.run('ask-back', q.id, 'Which part?')).code, 0); assert.equal(await take(p), null); await api('POST', 'reply', { id: q.id, text: 'The loop' });
  const back = await take(p); assert.deepEqual(back.thread, [{ from: 'claude', text: 'Which part?' }, { from: 'user', text: 'The loop' }]);
  assert.equal((await p.run('answer', q.id, '--file', p.write('a.md', 'See [the limit](src:backend/src/transfers.js:5).'))).out, 'Published.');
  const saved = (await api('GET', 'questions')).body.saved[0]; assert.equal(saved.question, 'Why three tries?'); assert.equal(saved.node, 'backend');
  await api('POST', 'ask', { text: 'And after that?', replyTo: saved.id }); assert.deepEqual((await take(p)).history, [{ question: 'Why three tries?', answer: 'See [the limit](src:backend/src/transfers.js:5).' }]);
  assert.match((await p.run('check')).out, /0 errors/);
});
with_('a drawing request links the new level to its box', {}, async (p) => {
  const s = await p.serve(), api = await p.pageApi(s.url), ask = { kind: 'draw', diagram: 'containers', node: 'web' }; const a = (await api('POST', 'ask', ask)).body, b = (await api('POST', 'ask', ask)).body; assert.equal(a.id, b.id, 'joined');
  const q = await take(p), dir = path.join(p.root, 'docs/digger/diagrams'); assert.match((await p.run('answer', q.id, '--diagram', 'web-components')).err, /does not exist/);
  const d = { id: 'web-components', type: 'c4-component', title: 'Web app: components', description: 'x', question: 'x?', nodes: [{ id: 'api', kind: 'component', label: 'API client', description: 'Calls the backend.' }], edges: [] }; fs.writeFileSync(path.join(dir, 'web-components.json'), JSON.stringify(d));
  assert.match((await p.run('answer', q.id, '--diagram', 'web-components')).err, /add a source link/); d.nodes[0].source = ['web/src/api.js:1']; fs.writeFileSync(path.join(dir, 'web-components.json'), JSON.stringify(d));
  assert.equal((await p.run('answer', q.id, '--diagram', 'web-components')).out, 'Published.'); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'containers.json'))).nodes.find((n) => n.id === 'web').child, 'web-components');
});
with_('rfc-section keeps hand edits', {}, async (p) => {
  const f = path.join(p.root, 'docs/digger/features/sso/rfc.md'), put = (s, t, ...x) => p.run('rfc-section', 'sso', '--section', s, '--file', p.write('s.md', t), ...x);
  assert.equal((await put('Problem', 'People forget passwords.', '--title', 'SSO')).code, 0); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('forget', 'often forget'));
  assert.equal((await put('Proposal', 'Use the company login.')).code, 0); assert.match(fs.readFileSync(f, 'utf8'), /People often forget passwords\.\n\n## Proposal/); assert.match((await put('Problem', 'x')).err, /already exists/); assert.equal((await p.run('rfc-section', '../x', '--section', 'Problem', '--file', f)).code, 1);
});
with_('never picks a port that browsers refuse to open', {}, async (p) => {
  let i = 0, root; do root = path.join(p.dir, 'p' + i++); while (parseInt(hash(root).slice(0, 6), 16) % 1000 !== 360); // 5060
  fs.cpSync(p.root, root, { recursive: true }); const s = spawn('node', [CLI, 'serve', '--project', root], { env: p.env }); let log = ''; s.stdout.on('data', (d) => (log += d));
  try { await until(() => /http:\S+/.test(log), 'server'); assert.ok(![5060, 5061].includes(+/localhost:(\d+)/.exec(log)[1]), log); } finally { s.kill('SIGKILL'); }
});
