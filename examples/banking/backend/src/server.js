import http from 'node:http';
import { signIn, requireUser } from './signin.js';
import { createTransfer } from './transfers.js';
import { listAccounts } from './accounts.js';

const routes = {
  'POST /api/sign-in': (req) => signIn(req.body),
  'POST /api/transfers': (req) => createTransfer(requireUser(req), req.body),
  'GET /api/accounts': (req) => listAccounts(requireUser(req)),
};

http.createServer(async (req, res) => {
  const handler = routes[`${req.method} ${req.url}`];
  if (!handler) return res.writeHead(404).end();
  res.end(JSON.stringify(await handler(req)));
}).listen(8080);
