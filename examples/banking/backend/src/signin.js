import { db } from './db.js';
import { sendEmail } from './email.js';

const sessions = new Map();

export async function signIn({ email, password }) {
  const user = await db.findUser(email, password);
  if (!user) throw new Error('Wrong email or password');
  const token = crypto.randomUUID();
  sessions.set(token, user);
  await sendEmail(user.email, 'New sign-in to your account');
  return { token };
}

export function requireUser(req) {
  const user = sessions.get(req.headers.authorization);
  if (!user) throw new Error('Please sign in');
  return user;
}
