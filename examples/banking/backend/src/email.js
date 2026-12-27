const EMAIL_URL = process.env.EMAIL_URL;

/** Hands the message to the external email service. */
export const sendEmail = (to, text) => fetch(EMAIL_URL, { method: 'POST', body: JSON.stringify({ to, text }) });
