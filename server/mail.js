import { appendFileSync } from 'node:fs'
import nodemailer from 'nodemailer'

// Con SMTP_URL envía de verdad. Sin ella, guarda el correo en outbox.log (solo para desarrollo).
export function createMailer({
  smtpUrl = process.env.SMTP_URL,
  from = process.env.MAIL_FROM ?? 'Be Aware <no-reply@example.com>',
  outbox = process.env.OUTBOX_PATH ?? 'outbox.log',
} = {}) {
  const transport = smtpUrl ? nodemailer.createTransport(smtpUrl) : null
  return async ({ to, subject, text }) => {
    if (transport) return transport.sendMail({ from, to, subject, text })
    appendFileSync(outbox, `--- ${new Date().toISOString()} para ${to}\nAsunto: ${subject}\n\n${text}\n\n`)
  }
}
