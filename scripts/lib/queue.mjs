import fs from 'node:fs';
import path from 'node:path';

const KINDS = ['question', 'draw', 'rfc-section'];
const TEXT_LIMIT = 8000;
const now = () => new Date().toISOString();
export class QueueError extends Error {}

/** The single source of truth for page requests. Only the server process uses this class. */
export class Queue {
  constructor(file, { stallMs = 600_000, onChange = () => {} } = {}) {
    Object.assign(this, { file, stallMs, onChange, next: 1, items: [] });
    if (fs.existsSync(file)) {
      try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); this.next = s.next; this.items = s.items; }
      catch { fs.renameSync(file, `${file}.broken-${Date.now()}`); }
    }
    // The session that was working on these is gone. A late answer is still accepted.
    for (const r of this.items) if (r.state === 'working') Object.assign(r, { state: 'queued', progress: null });
  }
  save() {
    // Keep finished work out of the live file once it is long done; answers live in the repo.
    const done = this.items.filter((r) => ['answered', 'cancelled'].includes(r.state));
    if (done.length > 200) { const drop = new Set(done.slice(0, done.length - 200)); this.items = this.items.filter((r) => !drop.has(r)); }
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(this.file + '.tmp', JSON.stringify({ next: this.next, items: this.items }, null, 1), { mode: 0o600 });
    fs.renameSync(this.file + '.tmp', this.file);
    this.onChange();
  }
  get(id) { const r = this.items.find((x) => x.id === id); if (!r) throw new QueueError(`no request ${id}`); return r; }
  count(state) { return this.items.filter((r) => r.state === state).length; }

  add(input) {
    const kind = KINDS.includes(input.kind) ? input.kind : 'question';
    const str = (v, n = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
    const r = { id: '', kind, text: str(input.text, TEXT_LIMIT), page: str(input.page), diagram: str(input.diagram), node: str(input.node),
      section: str(input.section), selection: str(input.selection, 2000), replyTo: str(input.replyTo), clientId: str(input.clientId),
      state: 'queued', attempt: 1, progress: null, thread: [], createdAt: now(), touchedAt: now() };
    if (kind === 'draw' ? !r.diagram : !r.text) throw new QueueError(kind === 'draw' ? 'a drawing request needs a diagram' : 'the question is empty');
    const same = this.items.find((x) => (r.clientId && x.clientId === r.clientId)
      || (kind === 'draw' && x.kind === 'draw' && x.diagram === r.diagram && x.node === r.node && ['queued', 'working', 'needs-reply'].includes(x.state)));
    if (same) return same;
    r.id = `q${this.next++}`;
    this.items.push(r); this.save();
    return r;
  }
  take() {
    const r = this.items.find((x) => x.state === 'queued');
    if (!r) return null;
    this.set(r, { state: 'working', progress: 'Starting' });
    return r;
  }
  set(r, change) { Object.assign(r, change, { touchedAt: now() }); this.save(); return r; }
  progress(id, text) {
    const r = this.get(id);
    if (r.state !== 'working') throw new QueueError(`${id} is ${r.state}, not being worked on`);
    return this.set(r, { progress: String(text).slice(0, 200) });
  }
  /** First answer wins, including one that arrives after the request went back in the queue. */
  answer(id, change) {
    const r = this.get(id);
    if (['answered', 'cancelled'].includes(r.state)) return { ignored: true, state: r.state };
    this.set(r, { ...change, state: 'answered', progress: null });
    return { ignored: false };
  }
  askBack(id, text) {
    const r = this.get(id);
    if (r.state !== 'working') throw new QueueError(`${id} is ${r.state}, not being worked on`);
    r.thread.push({ from: 'claude', text: String(text).slice(0, TEXT_LIMIT) });
    return this.set(r, { state: 'needs-reply', progress: null });
  }
  reply(id, text) {
    const r = this.get(id);
    if (r.state !== 'needs-reply') throw new QueueError(`${id} is not waiting for a reply`);
    if (!String(text ?? '').trim()) throw new QueueError('the reply is empty');
    r.thread.push({ from: 'user', text: String(text).slice(0, TEXT_LIMIT) });
    return this.set(r, { state: 'queued' });
  }
  fail(id, reason) {
    const r = this.get(id);
    if (['answered', 'cancelled'].includes(r.state)) return r;
    return this.set(r, { state: 'failed', error: String(reason).slice(0, 500), progress: null });
  }
  cancel(id) {
    const r = this.get(id);
    if (!['queued', 'needs-reply', 'failed'].includes(r.state)) throw new QueueError(`${id} is ${r.state} and can't be cancelled`);
    return this.set(r, { state: 'cancelled' });
  }
  retry(id) {
    const r = this.get(id);
    if (r.state !== 'failed') throw new QueueError(`${id} has not failed`);
    return this.set(r, { state: 'queued', attempt: 1, error: null });
  }
  /** Put stalled work back once, then give up on it. */
  recover(at = Date.now()) {
    for (const r of this.items) if (r.state === 'working' && at - Date.parse(r.touchedAt) > this.stallMs) {
      if (r.attempt >= 2) this.fail(r.id, 'Claude stopped twice while working on this.');
      else this.set(r, { state: 'queued', attempt: r.attempt + 1, progress: null });
    }
  }
}
