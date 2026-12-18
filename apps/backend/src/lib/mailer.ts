import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transporter =
  env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD
    ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 587,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    })
    : null;

export async function sendVerificationEmail(to: string, code: string, locale: string): Promise<void> {
  const subject = SUBJECT_BY_LOCALE[locale] ?? SUBJECT_BY_LOCALE.en;
  const text = `${code}`;

  if (!transporter) {
    // No SMTP configured (local dev) — log instead of sending, never swallow the code silently.
    console.log(`[mailer] verification code for ${to}: ${code}`);
    return;
  }

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text: `${text}\n\n${BODY_BY_LOCALE[locale] ?? BODY_BY_LOCALE.en}`,
  });
}

export async function sendPasswordResetEmail(to: string, code: string, locale: string): Promise<void> {
  const subject = RESET_SUBJECT_BY_LOCALE[locale] ?? RESET_SUBJECT_BY_LOCALE.en!;
  const body = RESET_BODY_BY_LOCALE[locale] ?? RESET_BODY_BY_LOCALE.en!;
  const copyHint = RESET_COPY_HINT_BY_LOCALE[locale] ?? RESET_COPY_HINT_BY_LOCALE.en!;

  if (!transporter) {
    // A reset code is an authentication secret, so never print it to logs.
    console.log(`[mailer] password reset requested for ${to}; SMTP is not configured`);
    return;
  }

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text: `${subject}\n\n${code}\n\n${copyHint}\n\n${body}`,
    html: `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background-color:#f3f6f3;font-family:Arial,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background-color:#ffffff;border-radius:14px;">
    <tr><td style="padding:32px 28px;text-align:center;">
      <p style="margin:0 0 24px;color:#4f8266;font-size:20px;font-weight:bold;">BOB</p>
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;">${escapeHtml(subject)}</h1>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#4b5563;">${escapeHtml(body)}</p>
      <div style="padding:18px;background-color:#eef5f0;border:1px solid #d3e4d8;border-radius:10px;">
        <span style="font-size:32px;font-weight:bold;letter-spacing:5px;color:#366346;">${escapeHtml(code)}</span>
      </div>
      <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#6b7280;">${escapeHtml(copyHint)}</p>
    </td></tr>
  </table>
</body></html>`,
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

const RESET_COPY_HINT_BY_LOCALE: Record<string, string> = {
  en: "Select and copy the code, then enter it in the BOB app.",
  de: "Wähle den Code aus und kopiere ihn. Gib ihn dann in der BOB-App ein.",
  es: "Selecciona y copia el código; después introdúcelo en la aplicación BOB.",
  fr: "Sélectionnez et copiez le code, puis saisissez-le dans l’application BOB.",
};

const SUBJECT_BY_LOCALE: Record<string, string> = {
  en: "Your BOB verification code",
  de: "Dein BOB-Bestätigungscode",
  es: "Tu código de verificación de BOB",
  fr: "Votre code de vérification BOB",
};

const BODY_BY_LOCALE: Record<string, string> = {
  en: "Enter this code in the app to verify your email. It expires in 15 minutes.",
  de: "Gib diesen Code in der App ein, um deine E-Mail-Adresse zu bestätigen. Er läuft in 15 Minuten ab.",
  es: "Introduce este código en la app para verificar tu correo electrónico. Caduca en 15 minutos.",
  fr: "Saisissez ce code dans l’application pour vérifier votre adresse e-mail. Il expire dans 15 minutes.",
};

const RESET_SUBJECT_BY_LOCALE: Record<string, string> = {
  en: "Reset your BOB password",
  de: "Setze dein BOB-Passwort zurück",
  es: "Restablece tu contraseña de BOB",
  fr: "Réinitialisez votre mot de passe BOB",
};

const RESET_BODY_BY_LOCALE: Record<string, string> = {
  en: "Enter this code in the app to set a new password. It expires in 15 minutes. If you did not request this, you can ignore this email.",
  de: "Gib diesen Code in der App ein, um ein neues Passwort festzulegen. Er läuft in 15 Minuten ab. Wenn du dies nicht angefordert hast, kannst du diese E-Mail ignorieren.",
  es: "Introduce este código en la app para establecer una nueva contraseña. Caduca en 15 minutos. Si no lo solicitaste, puedes ignorar este correo.",
  fr: "Saisissez ce code dans l’application pour définir un nouveau mot de passe. Il expire dans 15 minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.",
};
