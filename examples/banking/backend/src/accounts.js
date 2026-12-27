import { coreBank } from './corebank.js';

export const listAccounts = (user) => coreBank.accounts(user.customerId);
