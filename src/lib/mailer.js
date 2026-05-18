import nodemailer from 'nodemailer';
import logger from './logger.js';

const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = Number(process.env.SMTP_PORT);
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;

export const isMailerConfigured = !!(SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS);

if (!isMailerConfigured) {
  logger.warn(
    '[Mailer] SMTP not fully configured — email sending is disabled.',
    'Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS in .env to enable.',
  );
}

const transporter = isMailerConfigured
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })
  : null;

export default transporter;
