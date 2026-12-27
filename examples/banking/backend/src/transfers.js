import { db } from './db.js';
import { coreBank } from './corebank.js';
import { sendEmail } from './email.js';

const MAX_TRIES = 3;

/** States: pending -> sent -> done, or pending -> failed. */
export async function createTransfer(user, { from, to, amount }) {
  const transfer = await db.insertTransfer({ user: user.id, from, to, amount, state: 'pending' });
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    try {
      const ref = await coreBank.move(transfer.id, from, to, amount);
      await db.setState(transfer.id, 'sent', ref);
      break;
    } catch (error) {
      if (attempt === MAX_TRIES) {
        await db.setState(transfer.id, 'failed');
        throw error;
      }
    }
  }
  sendEmail(user.email, `Transfer of ${amount} sent`);
  return transfer;
}

/** The core banking system calls this when the money has arrived. */
export async function confirmTransfer(id) {
  await db.setState(id, 'done');
}
