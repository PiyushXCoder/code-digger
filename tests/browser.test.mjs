// Needs a browser: PW=<path to playwright-core> CHROME=<path to chrome> npm test
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
import { project, until, sleep } from './helpers.mjs';
const { PW, CHROME } = process.env, skip = !(PW && CHROME) && 'set PW and CHROME to run browser tests';
const it = (name, opts, fn) => test(name, { skip }, async () => {
  const p = await project(opts), b = await createRequire(import.meta.url)(PW).chromium.launch({ executablePath: CHROME }); const problems = [];
  try { const s = await p.serve(), page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/ERR_CONNECTION|ERR_INCOMPLETE|403|404/.test(m.text()) && problems.push(m.text()));
    const open = async (h) => { await page.goto(s.url + '#/' + h); await page.waitForSelector('svg.view'); await sleep(250); }; await fn({ p, s, page, open }); assert.deepEqual(problems, []); }
  finally { await b.close(); await p.end(); }
});
const node = (id) => `svg.view [data-item="n:${id}"]`, title = (page) => page.locator('figure .head b').first().textContent();
const take = async (p) => { const r = await p.run('take'); return r.out === 'empty' ? null : JSON.parse(r.out); };
const component = { id: 'web-components', type: 'c4-component', title: 'Web app: components', description: 'Inside the web app.', question: 'What is inside?', nodes: [{ id: 'api', kind: 'component', label: 'API client', description: 'Calls the backend.', source: ['web/src/api.js:1'] }], edges: [] };

it('charts draw with a title, description, labels and legend, and nothing overlaps', {}, async ({ page, open }) => {
  for (const key of ['context', 'containers', 'backend-components', 'transfer-states', 'deployment', 'transfer-data', 'transfer-sequence', 'tcp-header', 'heap-page']) {
    await open('d/' + key); const r = await page.evaluate(() => {
      const f = document.querySelector('figure'), nums = (s) => s.split(',').map(Number), boxes = [...f.querySelectorAll('.view [data-box]')].map((g) => nums(g.dataset.box)), labels = [...f.querySelectorAll('.view [data-label]')].map((g) => nums(g.dataset.label)), hit = (a, b) => a[0] + 0.5 < b[0] + b[2] && b[0] + 0.5 < a[0] + a[2] && a[1] + 0.5 < b[1] + b[3] && b[1] + 0.5 < a[1] + a[3];
      const all = [...boxes, ...labels]; let clash = 0; all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (hit(a, b)) clash++; }));
      let spill = 0; for (const g of f.querySelectorAll('.view [data-box]')) { const [x, y, w, h] = nums(g.dataset.box); for (const t of g.querySelectorAll(':scope > text')) { const b = t.getBBox(); if (b.x < x - 1 || b.x + b.width > x + w + 1 || b.y < y - 1 || b.y + b.height > y + h + 2) spill++; } }
      return { clash, spill, boxes: boxes.length, title: f.querySelector('.head b').textContent, desc: f.querySelector('.desc').textContent, legend: f.querySelectorAll('.legend text').length, bad: f.querySelectorAll('.note').length, gradient: f.querySelectorAll('linearGradient, radialGradient, filter').length };
    });
    assert.ok(r.boxes > 2 && r.title && r.desc && r.legend > 1, key); assert.equal(r.clash, 0, `${key}: overlaps`); assert.equal(r.spill, 0, `${key}: text outside its box`); assert.equal(r.bad + r.gradient, 0, key);
  }
});
it('hover shows details and fades the rest; click pins; the tooltip stays on screen', {}, async ({ page, open }) => {
  await open('d/backend-components'); await page.hover(node('signin')); const tip = page.locator('#tip'); await tip.waitFor(); const text = await tip.textContent();
  for (const t of ['Sign-in', 'Component', 'Checks passwords', 'Finds the user → Database', 'backend/src/signin.js:6', 'Double-click']) assert.ok(text.includes(t), t);
  assert.equal(await page.locator(node('accounts')).evaluate((e) => (e.classList.contains('near'))), false); assert.equal(await page.locator(node('db')).evaluate((e) => e.classList.contains('near')), true); await sleep(200); assert.ok(+(await page.locator(node('accounts')).evaluate((e) => getComputedStyle(e).opacity)) < 0.5);
  await page.hover('svg.view [data-item="e:4"][data-label]'); assert.match(await tip.textContent(), /Finds the user.*Sign-in → Database/s);
  await page.click(node('signin')); await tip.getByText('backend/src/signin.js:6').click(); await page.locator('#source .hit').waitFor(); assert.match(await page.locator('#source .hit').textContent(), /export async function signIn/); await page.locator('#source button').click();
  for (const [w, h] of [[1280, 900], [700, 500]]) { await page.setViewportSize({ width: w, height: h }); await sleep(900); for (const g of await page.locator('svg.view [data-box]').all()) { await g.scrollIntoViewIfNeeded(); await page.keyboard.press('Escape'); await g.click({ position: { x: 6, y: 30 } }); const r = await tip.boundingBox(); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= w && r.y + r.height <= h, JSON.stringify([w, h, r])); } }
  await open('d/context'); await page.hover('svg.view [data-item="e:3"][data-label]'); assert.match(await tip.textContent(), /Unverified/);
});
it('zoom, pan, fit, full screen, download and keyboard', {}, async ({ page, open }) => {
  await open('d/containers'); const z = () => page.evaluate(() => { const m = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(document.querySelector('svg.view .body').getAttribute('transform')); return { x: +m[1], y: +m[2], s: +m[3] }; });
  const a = await z(); await page.getByRole('button', { name: 'Zoom in' }).click(); const b = await z(); assert.ok(b.s > a.s); await page.getByRole('button', { name: 'Fit' }).click(); const fit = await page.evaluate(() => { const v = document.querySelector('svg.view').getBoundingClientRect(), g = document.querySelector('svg.view .body').getBoundingClientRect(); return g.top >= v.top - 1 && g.bottom <= v.bottom + 1; }); assert.ok(fit);
  await page.mouse.move(400, 500); const s0 = await z(); await page.mouse.wheel(0, 150); await sleep(200); assert.ok(await page.evaluate(() => scrollY) > 0, 'plain scroll moves the page'); assert.deepEqual(await z(), s0); await page.keyboard.down('Control'); await page.mouse.wheel(0, -100); await page.keyboard.up('Control'); await sleep(100); assert.ok((await z()).s > s0.s);
  await page.evaluate(() => scrollTo(0, 0)); await page.getByRole('button', { name: 'Fit' }).click(); const box = await page.locator(node('backend')).boundingBox(), p0 = await z(); await page.mouse.move(box.x + 40, box.y + 30); await page.mouse.down(); await page.mouse.move(box.x + 90, box.y + 60, { steps: 5 }); await page.mouse.up(); const p1 = await z(); assert.equal(Math.round(p1.x - p0.x), 50); assert.equal(Math.round(p1.y - p0.y), 30); assert.equal(await page.locator('#tip.pinned').count(), 0, 'a drag is not a click'); assert.match(await title(page), /containers/);
  await page.getByRole('button', { name: 'Full screen' }).click(); await sleep(400); assert.ok(await page.evaluate(() => document.fullscreenElement?.tagName === 'FIGURE')); await page.hover(node('backend')); assert.ok(await page.locator('#tip').isVisible()); await page.getByRole('button', { name: 'Full screen' }).click(); await sleep(400);
  for (const key of ['containers', 'transfer-sequence', 'tcp-header']) { await open('d/' + key); const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download as SVG' }).click()]), svg = fs.readFileSync(await dl.path(), 'utf8'); assert.ok(svg.includes('Legend')); const alone = await page.context().newPage(); await alone.setContent(`<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`); await alone.waitForFunction(() => document.images[0].complete); assert.ok(await alone.evaluate(() => document.images[0].naturalWidth) > 300, key); await alone.close(); }
  await open('d/context'); await page.locator('figure button').last().focus(); for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(() => document.activeElement.dataset?.item === 'n:bank')) break; } assert.ok(await page.locator('#tip').isVisible(), 'focus shows the tooltip'); await page.keyboard.press('Enter'); await until(async () => /containers/.test(await title(page)), 'Enter opens'); await page.keyboard.press('Escape'); await until(async () => /system context/.test(await title(page)), 'Esc goes up');
  await sleep(400); const k0 = await z(); assert.ok(await page.evaluate(() => document.activeElement.dataset?.item), 'focus is kept'); await page.keyboard.press('+'); assert.ok((await z()).s > k0.s);
});
it('participant names stay visible while a sequence is dragged', {}, async ({ page, open }) => {
  await open('d/transfer-sequence'); await page.getByRole('button', { name: 'Zoom in' }).click(); const v = await page.locator('svg.view').boundingBox(); await page.mouse.move(v.x + 30, v.y + 500); await page.mouse.down(); await page.mouse.move(v.x + 30, v.y + 200, { steps: 4 }); await page.mouse.up(); const h = await page.locator('svg.view .header').boundingBox(); assert.ok(Math.abs(h.y - v.y) < 4, JSON.stringify([h, v]));
});
it('double-click opens a level, and asks Claude for a missing one', { inbox: true }, async ({ p, page, open }) => {
  await until(() => p.messages().length, 'startup ring'); await p.run('hello'); await open('overview'); await page.dblclick(node('bank')); await until(async () => /containers/.test(await title(page)), 'containers'); await page.dblclick(node('backend')); await until(async () => /Backend: components/.test(await title(page)), 'components');
  assert.match(await page.locator('.crumbs').first().textContent(), /system context › Internet banking: containers › Backend: components/); await page.locator('.crumbs button').nth(1).click(); await until(async () => /containers/.test(await title(page)), 'crumb');
  await page.dblclick(node('web')); await page.locator('.waiting').first().getByText('Drawing "Web app"').waitFor(); await until(() => p.messages().length === 2, 'ring'); const r = await take(p); assert.deepEqual([r.kind, r.diagram, r.node], ['draw', 'containers', 'web']); await p.run('progress', r.id, 'Reading api.js'); await page.locator('.waiting').first().getByText('Reading api.js').waitFor();
  fs.writeFileSync(path.join(p.root, 'docs/digger/diagrams/web-components.json'), JSON.stringify(component)); await p.run('answer', r.id, '--diagram', 'web-components'); await until(async () => /Web app: components/.test(await title(page)), 'new level opens by itself');
});
it('with nobody listening, a drawing request says how to resume', {}, async ({ page, open }) => { await open('d/containers'); await page.dblclick(node('web')); await page.locator('.waiting', { hasText: /not listening.*\/code-digger/ }).waitFor(); });
it('asking about a box: progress, then an answer with working links, beside the chart', { inbox: true }, async ({ p, page, open }) => {
  await until(() => p.messages().length, 'ring'); await p.run('hello'); await open('overview'); await page.locator('#status', { hasText: 'Claude is listening' }).waitFor(); await page.click(node('core')); await page.getByRole('button', { name: 'Ask about this', exact: true }).click(); assert.match(await page.locator('#ask .about').textContent(), /Core banking system/); await page.fill('#ask textarea', 'Who <b>owns</b> this?'); await page.keyboard.press('Control+Enter');
  const live = page.locator('.qa'); await live.getByText('In the queue, next.').waitFor(); const r = await take(p); assert.deepEqual([r.diagram, r.node, r.page, r.text], ['context', 'core', 'overview', 'Who <b>owns</b> this?']); await p.run('progress', r.id, 'Reading corebank.js'); await live.getByText('Reading corebank.js').waitFor();
  await p.run('answer', r.id, '--file', p.write('a.md', '**Another team.** See [the client](src:backend/src/corebank.js:9). <img src=x onerror=alert(1)><script>window.hacked=1</script> [bad](javascript:alert(1))')); const a = page.locator('[data-diagram="context"] .qa[data-answer]'); await a.waitFor(); assert.equal(await a.locator('img, script, a[href^="javascript"]').count(), 0); assert.equal(await page.evaluate(() => window.hacked), undefined); assert.match(await a.textContent(), /Who <b>owns<\/b> this\?/);
  await a.getByText('the client').click(); assert.match(await page.locator('#source .hit').textContent(), /coreBank/); await page.locator('#source button').click();
  await a.getByText('Follow up').click(); await page.fill('#ask textarea', 'Since when?'); await page.locator('#ask form button[type=submit]').click(); await until(async () => page.locator('[data-live]').count(), 'follow-up'); const f = await take(p); assert.equal(f.history[0].question, 'Who <b>owns</b> this?');
  await p.run('ask-back', f.id, 'By year or release?'); await page.locator('.qa textarea').fill('Year'); await page.getByRole('button', { name: 'Reply' }).click(); const g = await until(() => take(p), 'reply'); assert.equal(g.thread[1].text, 'Year'); await p.run('fail', g.id, 'No history in the repo'); await page.getByText('Failed: No history').waitFor(); await page.getByRole('button', { name: 'Retry' }).click(); await until(() => take(p), 'retry');
});
it('asking about selected text puts the answer under that paragraph', {}, async ({ p, page, open }) => {
  await open('overview'); const para = page.getByText('Balances are not stored here'); await para.selectText(); await para.dispatchEvent('mouseup'); await page.locator('#ask > button').click(); assert.match(await page.locator('#ask .about').textContent(), /Balances are not stored/); await page.fill('#ask textarea', 'Why?'); await page.keyboard.press('Control+Enter'); await page.locator('.qa').waitFor(); const r = await take(p); assert.match(r.selection, /Balances are not stored/); await p.run('answer', r.id, '--file', p.write('a.md', 'By design.')); await page.locator('.qa[data-answer]').waitFor(); assert.match(await page.locator('.qa[data-answer]').evaluate((e) => e.previousElementSibling.textContent), /Balances/);
});
it('edits show without a reload; a question asked while the server is down is sent later', {}, async ({ p, s, page, open }) => {
  await open('overview'); await page.evaluate(() => { window.mark = 1; }); const f = path.join(p.root, 'docs/digger/diagrams/context.json'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"Email service"', '"Mail service"')); await page.locator('svg.view text', { hasText: 'Mail service' }).first().waitFor(); const o = path.join(p.root, 'docs/digger/overview.md'); fs.appendFileSync(o, '\nA new line.\n'); await page.getByText('A new line.').waitFor(); assert.equal(await page.evaluate(() => window.mark), 1);
  s.kill('SIGKILL'); await page.locator('#status', { hasText: 'not listening' }).waitFor(); await page.locator('#ask > button').click(); await page.fill('#ask textarea', 'Saved for later?'); await page.keyboard.press('Control+Enter'); await page.locator('.qa', { hasText: 'Your request is saved' }).waitFor(); await p.serve(); await page.waitForFunction(() => !window.mark, null, { timeout: 15000 }); assert.equal((await until(() => take(p), 'sent')).text, 'Saved for later?'); assert.equal(await take(p), null);
});
it('out-of-date notices appear when a source file changes', {}, async ({ p, page, open }) => {
  const git = (...a) => execFileSync('git', ['-C', p.root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' }).trim(); git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'x'); const c = git('rev-parse', '--short=10', 'HEAD'), f = path.join(p.root, 'docs/digger/diagrams/containers.json'), d = JSON.parse(fs.readFileSync(f)); d.commit = c; fs.writeFileSync(f, JSON.stringify(d)); const o = path.join(p.root, 'docs/digger/overview.md'); fs.writeFileSync(o, fs.readFileSync(o, 'utf8').replace('---\n', `---\ncommit: "${c}"\n`));
  await open('overview'); assert.equal(await page.locator('.note').count(), 0); fs.appendFileSync(path.join(p.root, 'backend/src/server.js'), '// changed\n'); await page.reload(); await page.locator('article > .note', { hasText: 'backend/src/server.js' }).waitFor(); await page.locator('figure .note', { hasText: 'May be out of date' }).getByRole('button', { name: 'Redraw' }).click(); const r = await until(() => take(p), 'redraw'); assert.deepEqual([r.kind, r.diagram, r.node], ['draw', 'containers', null]);
});
it('feature pages: own diagrams, status tags, RFC buttons and "Add to RFC"', {}, async ({ p, page, open }) => {
  const dir = path.join(p.root, 'docs/digger/features/sso'); fs.mkdirSync(dir + '/diagrams', { recursive: true }); const d = JSON.parse(fs.readFileSync(path.join(p.root, 'docs/digger/diagrams/containers.json'))); d.title = 'Containers with SSO'; d.nodes.push({ id: 'idp', kind: 'external', label: 'Company login', description: 'Checks identity.', status: 'new', unverified: true }); d.nodes.find((n) => n.id === 'backend').status = 'changed'; d.nodes.find((n) => n.id === 'email').status = 'removed'; d.edges.push({ from: 'backend', to: 'idp', label: 'Checks sign-in', status: 'new', unverified: true });
  fs.writeFileSync(dir + '/diagrams/containers.json', JSON.stringify(d)); fs.writeFileSync(dir + '/index.md', '# SSO sign-in\n\n{{diagram:containers}}\n'); assert.match((await p.run('check')).out, / 0 errors/); await open('features/sso/index'); assert.equal(await title(page), 'Containers with SSO'); for (const t of ['NEW', 'CHANGED', 'REMOVED']) assert.equal(await page.locator('.tag text', { hasText: t }).count(), 1);
  await page.dblclick(node('backend')); await until(async () => /Backend: components/.test(await title(page)), 'shared child opens from a feature'); await page.getByRole('button', { name: 'Start the RFC' }).click(); const r = await until(() => take(p), 'rfc'); assert.deepEqual([r.kind, r.section], ['rfc-section', 'Problem']); await p.run('rfc-section', 'sso', '--section', 'Problem', '--file', p.write('s.md', 'Too many passwords.')); assert.equal((await p.run('answer', r.id, '--done')).out, 'Published.');
  await page.goto(p.url ?? page.url().replace(/#.*/, '#/features/sso/rfc')); await page.getByText('Too many passwords.').waitFor(); await page.getByRole('button', { name: 'Draft the next section: How it works today' }).click(); const n = await until(() => take(p), 'next'); assert.equal(n.section, 'How it works today'); await p.run('answer', n.id, '--done');
  await page.locator('#ask > button').click(); await page.fill('#ask textarea', 'What if the login is down?'); await page.keyboard.press('Control+Enter'); const q = await until(() => take(p), 'q'); await p.run('answer', q.id, '--file', p.write('a.md', 'Nobody can sign in.')); await page.getByRole('button', { name: 'Add to RFC' }).click(); await page.getByLabel('Section').selectOption('Failure cases'); await page.getByRole('button', { name: 'Add', exact: true }).click(); const add = await until(() => take(p), 'add'); assert.deepEqual([add.kind, add.page, add.section, add.history[0].answer], ['rfc-section', 'features/sso/rfc', 'Failure cases', 'Nobody can sign in.']);
});
it('a chart inside an answer draws once and stays', {}, async ({ p, page, open }) => {
  await open('overview'); await page.locator('#ask > button').click(); await page.fill('#ask textarea', 'What if a transfer fails?'); await page.keyboard.press('Control+Enter'); const r = await until(() => take(p), 'q'); await p.run('answer', r.id, '--file', p.write('a.md', 'It is retried.\n\n{{diagram:transfer-sequence}}\n')); const chart = page.locator('.qa[data-answer] svg.view'); await chart.waitFor();
  await chart.evaluate((e) => { e.dataset.same = '1'; }); await page.locator('#ask > button').click(); await page.fill('#ask textarea', 'Another?'); await page.keyboard.press('Control+Enter'); await page.locator('[data-live]').waitFor(); await sleep(1500); assert.equal(await chart.getAttribute('data-same'), '1'); await page.hover('.qa svg.view [data-item="p:core"]'); assert.match(await page.locator('#tip').textContent(), /Core bank/);
});
it('the pane is full width, the chart is not, and the page does not overscroll', {}, async ({ page, open }) => {
  await page.setViewportSize({ width: 1800, height: 900 });
  for (const id of ['context', 'containers', 'backend-components', 'transfer-states', 'deployment', 'transfer-data']) {
    await open('d/' + id); const m = await page.evaluate(() => { const v = document.querySelector('svg.view').getBoundingClientRect(), b = document.querySelector('svg.view .body').getBoundingClientRect(); return { pane: v.width, right: innerWidth - v.right, chart: b.width, middle: Math.abs(b.x + b.width / 2 - v.x - v.width / 2) }; });
    assert.ok(m.pane > 1450 && m.right < 45, id + JSON.stringify(m)); assert.ok(m.chart < 1100 && m.middle < 30, id + JSON.stringify(m));
  }
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY), 'none');
});
it('dark mode: follows the system, can be chosen and is remembered; every chart colour changes; downloads stay light', {}, async ({ page, open }) => {
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  await page.emulateMedia({ colorScheme: 'dark' }); await open('d/containers'); assert.equal(await theme(), 'dark');
  await page.emulateMedia({ colorScheme: 'light' }); await until(async () => (await theme()) === 'light', 'follows the system');
  await page.selectOption('#theme', 'dark'); await page.reload(); await page.waitForSelector('svg.view'); assert.equal(await theme(), 'dark'); assert.equal(await page.inputValue('#theme'), 'dark');
  for (const key of ['context', 'containers', 'backend-components', 'transfer-states', 'deployment', 'transfer-data', 'transfer-sequence', 'tcp-header', 'heap-page']) {
    await open('d/' + key); const r = await page.evaluate(() => {
      const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((n) => { n /= 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const css = getComputedStyle(document.documentElement), bg = getComputedStyle(document.body).backgroundColor, fixed = [], dim = [];
      for (const e of document.querySelectorAll('.view *, .legend *')) for (const a of ['fill', 'stroke']) {
        const v = e.getAttribute(a) ?? ''; if (v.startsWith('#')) fixed.push(v); const n = /^var\((--c\w+)/.exec(v)?.[1]; if (n && !css.getPropertyValue(n)) fixed.push(n);
      }
      // Text against the nearest shape drawn behind it in the same group
      for (const t of document.querySelectorAll('.view text, .legend text')) {
        const shape = t.closest('.legend') ? null : [...t.parentNode.querySelectorAll(':scope > rect, :scope > path.edge-of')].filter((s) => (s.compareDocumentPosition(t) & 4) && !['none', 'transparent'].includes(getComputedStyle(s).fill) && s.getAttribute('fill-opacity') !== '0').filter((s) => { const a = s.getBBox(), b = t.getBBox(); return b.x >= a.x - 2 && b.x + b.width <= a.x + a.width + 2 && b.y >= a.y - 3 && b.y + b.height <= a.y + a.height + 3; }).at(-1);
        const [x, y] = [lum(getComputedStyle(t).fill), lum(shape ? getComputedStyle(shape).fill : bg)].sort((m, n) => n - m), ratio = (x + 0.05) / (y + 0.05); if (ratio < 4.5) dim.push(`${t.textContent} ${ratio.toFixed(1)}`);
      }
      return { fixed, dim };
    });
    assert.deepEqual(r, { fixed: [], dim: [] }, key);
  }
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download as SVG' }).click()]); const svg = fs.readFileSync(await file.path(), 'utf8'); assert.ok(svg.includes('#dae8fc') || svg.includes('#fff'), 'light'); assert.ok(!svg.includes('var('), 'no page variables');
});
it('the chart frame can be made taller by mouse or keys, keeps the zoom, survives a resize and resets', {}, async ({ page, open }) => {
  await open('d/transfer-sequence'); const h = () => page.locator('svg.view').evaluate((e) => e.getBoundingClientRect().height), z = () => page.locator('svg.view .body').getAttribute('transform'), grip = page.locator('.grip');
  await grip.scrollIntoViewIfNeeded(); const h0 = await h(), z0 = await z(), b = await grip.boundingBox(), x = b.x + b.width / 2, y = b.y + 7;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 100, { steps: 4 }); await page.mouse.up(); const h1 = await h(); assert.ok(Math.abs(h1 - (h0 - 100)) <= 2, `${h0} to ${h1}`);
  await grip.focus(); for (let i = 0; i < 3; i++) await page.keyboard.press('PageDown'); assert.ok(Math.abs(await h() - (h1 + 600)) <= 2); assert.equal(await z(), z0);
  await page.setViewportSize({ width: 1100, height: 900 }); await sleep(400); assert.ok(Math.abs(await h() - (h1 + 600)) <= 2, 'kept');
  await page.setViewportSize({ width: 1280, height: 900 }); await sleep(400); await grip.dblclick(); assert.ok(Math.abs(await h() - h0) <= 2, 'reset');
});
it('the code window closes on a click outside, not on one inside or a selection dragged out', {}, async ({ page, open }) => {
  await open('d/backend-components'); await page.click(node('signin')); await page.locator('#tip').getByText('backend/src/signin.js:6').click(); await page.locator('#source .hit').waitFor();
  const box = page.locator('#source'), b = await box.boundingBox(), shown = () => box.evaluate((e) => e.open);
  const c = await box.getByRole('button', { name: 'Close' }).boundingBox(); assert.ok(b.x + b.width - c.x - c.width < 40, 'Close is on the right');
  await page.mouse.click(b.x + 5, b.y + 5); assert.equal(await shown(), true, 'edge'); await page.locator('#source .hit').click(); assert.equal(await shown(), true, 'code');
  await page.mouse.move(b.x + 60, b.y + 80); await page.mouse.down(); await page.mouse.move(b.x - 40, b.y + 80, { steps: 3 }); await page.mouse.up(); assert.equal(await shown(), true, 'drag');
  await page.mouse.click(b.x - 40, b.y + 80); assert.equal(await shown(), false, 'outside');
});
it('code is coloured, readable in both themes, and its text is unchanged', {}, async ({ p, page, open }) => {
  const f = path.join(p.root, 'backend/src/odd.js'), code = ['/* starts here', '   <b>& ends</b> */', 'const a = `one', '${a} two`; // done', '', 'class Box { size() { return 12; } }']; fs.writeFileSync(f, code.join('\n'));
  fs.appendFileSync(path.join(p.root, 'docs/digger/overview.md'), '\n[odd](src:backend/src/odd.js:1-6)\n\n```js\nconst x = "<i>";\n```\n\n```nosuchlang\nconst y\n```\n');
  await open('overview'); await page.locator('main pre .hljs-keyword').waitFor(); assert.equal(await page.locator('main pre code').first().textContent(), 'const x = "<i>";\n'); assert.equal(await page.locator('main pre .hljs-keyword').count(), 1);
  await page.locator('[data-src$="odd.js:1-6"]').click(); await page.locator('#source .hljs-comment').first().waitFor();
  const lines = await page.locator('#source .hit').allTextContents(); assert.deepEqual(lines.map((l) => l.slice(7).trimEnd()), code.map((l) => l.trimEnd()));
  assert.equal(await page.locator('#source .hit').nth(1).locator('.hljs-comment').count(), 1, 'the comment carries on'); assert.equal(await page.locator('#source b:not(.head b)').count(), 0);
  for (const t of ['light', 'dark']) { const low = await page.evaluate((t) => {
    document.documentElement.dataset.theme = t; const css = getComputedStyle(document.documentElement), rgb = (v) => { const d = document.createElement('i'); d.style.color = css.getPropertyValue(v); document.body.append(d); const c = getComputedStyle(d).color.match(/[\d.]+/g).map(Number); d.remove(); return c; };
    const lum = (c) => { const v = c.slice(0, 3).map((n) => { n /= 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, out = [];
    for (const a of ['--s-word', '--s-text', '--s-num', '--s-name', '--s-type', '--s-note']) for (const b of ['--pale', '--hit']) { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((m, n) => n - m), r = (x + 0.05) / (y + 0.05); if (r < 4.5) out.push(`${t} ${a} on ${b}: ${r.toFixed(2)}`); } return out;
  }, t); assert.deepEqual(low, []); }
});
it('only a box that names a real product gets a logo, and it is small and inside its box', {}, async ({ page, open }) => {
  await open('d/containers');
  const got = await page.evaluate(async () => { const m = await import('/logos.js'); const out = {}; for (const t of ['Amazon SQS', 'AWS SQS FIFO queue', 'Amazon S3 bucket', 'PostgreSQL 17, port 5432', 'Java 21 on AWS Fargate', 'Apache Kafka 3.7', 'Amazon Route 53', 'nginx, port 443', 'Node.js', 'Kafka client', 'S3-compatible storage', 'src/redis/client.rs', 'SQL', 'HTTPS 443', 'lib/storage', 'constructor', '']) out[t] = Boolean((await m.logosFor([{ id: 1, kind: 'container', tech: t }])).size); return out; });
  assert.deepEqual(Object.entries(got).filter(([, v]) => v).map(([k]) => k), ['Amazon SQS', 'AWS SQS FIFO queue', 'Amazon S3 bucket', 'PostgreSQL 17, port 5432', 'Java 21 on AWS Fargate', 'Apache Kafka 3.7', 'Amazon Route 53', 'nginx, port 443']);
  for (const key of ['containers', 'transfer-sequence', 'deployment']) {
    await open('d/' + key); const r = await page.evaluate(() => [...document.querySelectorAll('.view image')].map((i) => { const [x, y, w, h] = i.closest('[data-box]').dataset.box.split(',').map(Number), b = i.getBBox(), t = [...i.closest('[data-box]').querySelectorAll(':scope > text')].map((e) => e.getBBox()); return { ok: b.width <= 16 && b.height <= 16 && b.x > x && b.x + b.width < x + w && b.y > y && b.y + b.height < y + h, clash: t.some((q) => q.x < b.x + b.width && q.x + q.width > b.x && q.y + 3 < b.y + b.height && q.y + q.height - 3 > b.y) }; }));
    assert.ok(r.length >= 1, key); for (const x of r) assert.deepEqual(x, { ok: true, clash: false }, key);
  }
});
