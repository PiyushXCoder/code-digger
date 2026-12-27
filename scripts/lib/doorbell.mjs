import net from 'node:net';

/** Posts to the inbox of the Claude Code session that started this process. The token stays in memory. */
export class SessionInbox {
  #token = process.env.CLAUDE_CODE_MESSAGING_TOKEN;
  path = process.env.CLAUDE_CODE_MESSAGING_SOCKET || null;
  #connect(lines) {
    return new Promise((resolve) => {
      if (!this.path) return resolve(false);
      const c = net.connect(this.path, () => c.end(lines.map((l) => JSON.stringify(l) + '\n').join('')));
      c.setTimeout(3000, () => { c.destroy(); resolve(false); });
      c.on('error', () => resolve(false)); c.on('close', (bad) => resolve(!bad)); c.resume();
    });
  }
  // The auth line is documented. The message line is not: it was found by trial, so callers
  // must confirm delivery with `digger hello` and never assume that a post arrived.
  post(content) {
    const auth = this.#token ? [{ type: 'auth', token: this.#token }] : [];
    return this.#connect([...auth, { type: 'user', message: { role: 'user', content } }]);
  }
  alive() { return this.#connect([]); }
}
export const socketAlive = (p) => new Promise((resolve) => {
  if (!p) return resolve(false);
  const c = net.connect(p, () => { c.end(); resolve(true); }); c.on('error', () => resolve(false));
});
