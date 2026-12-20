import nodemailer from 'nodemailer';

export type EmailProvider = 'smtp' | 'resend' | 'none';

export interface EmailDeliveryStatus {
  configured: boolean;
  provider: EmailProvider;
  fromAddress?: string;
}

export interface PasswordResetEmailPayload {
  toEmail: string;
  displayName: string;
  code: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export type CustomEmailSender = (payload: PasswordResetEmailPayload) => Promise<{ ok: boolean; error?: string }>;

let customSenderForTesting: CustomEmailSender | null = null;

export function setCustomEmailSenderForTesting(sender: CustomEmailSender | null): void {
  customSenderForTesting = sender;
}

export function resolvePublicAppUrl(): string {
  const candidates = [
    process.env.APP_URL,
    process.env.SHARED_APP_URL,
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (trimmed && trimmed !== 'MY_APP_URL' && /^https?:\/\//i.test(trimmed)) {
      return trimmed.replace(/\/+$/, '');
    }
  }
  const port = Number(process.env.PORT || 3000);
  return `http://localhost:${port}`;
}

export function getEmailDeliveryStatus(): EmailDeliveryStatus {
  if (customSenderForTesting) {
    return {
      configured: true,
      provider: 'smtp',
      fromAddress: 'no-reply@medivision.local',
    };
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const mailFrom = process.env.MAIL_FROM?.trim() || process.env.SMTP_FROM?.trim();

  if (resendApiKey && mailFrom) {
    return {
      configured: true,
      provider: 'resend',
      fromAddress: mailFrom,
    };
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpFrom = mailFrom || smtpUser;

  if (smtpHost && smtpFrom && (smtpUser ? Boolean(smtpPass) : true)) {
    return {
      configured: true,
      provider: 'smtp',
      fromAddress: smtpFrom,
    };
  }

  return {
    configured: false,
    provider: 'none',
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendPasswordResetEmail(
  payload: PasswordResetEmailPayload,
): Promise<{ ok: boolean; provider: EmailProvider; error?: string }> {
  if (customSenderForTesting) {
    const res = await customSenderForTesting(payload);
    return { ok: res.ok, provider: 'smtp', error: res.error };
  }

  const status = getEmailDeliveryStatus();
  if (!status.configured || !status.fromAddress) {
    return {
      ok: false,
      provider: 'none',
      error: 'Outbound email delivery is not configured on this server.',
    };
  }

  const subject = 'MediVision AI — Password Reset Verification';
  const safeName = escapeHtml(payload.displayName || 'Account Holder');
  const safeCode = escapeHtml(payload.code);
  const safeUrl = escapeHtml(payload.resetUrl);

  const textBody = [
    `Hello ${payload.displayName || 'Account Holder'},`,
    '',
    'We received a request to reset your MediVision AI account password.',
    `Verification code: ${payload.code}`,
    '',
    `Or open this verification link: ${payload.resetUrl}`,
    '',
    `This verification code and link expire in ${payload.expiresInMinutes} minutes and can only be used once.`,
    'If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1e2f2b; max-width: 560px; margin: 0 auto; padding: 24px; background: #f8f6f1; border: 1px solid #d9d5cc; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; color: #1e4b3d;">MediVision AI Password Reset</h2>
      <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">Hello ${safeName},</p>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">Use the single-use verification code below or follow the verification link to set a new password:</p>
      <div style="background: #e8f1ec; border: 1px solid #b9d6c6; border-radius: 8px; padding: 14px 18px; text-align: center; margin: 0 0 18px;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #285a4b; font-weight: 600;">Verification Code</div>
        <div style="font-family: monospace; font-size: 24px; font-weight: 700; letter-spacing: 0.14em; color: #173a2f; margin-top: 4px;">${safeCode}</div>
      </div>
      <p style="margin: 0 0 18px; text-align: center;">
        <a href="${safeUrl}" style="display: inline-block; background: #285a4b; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 20px; border-radius: 8px;">Verify Email &amp; Reset Password</a>
      </p>
      <p style="margin: 0 0 8px; font-size: 12px; color: #4d5d58;">This code and link expire in ${payload.expiresInMinutes} minutes and are invalidated after a single use.</p>
      <p style="margin: 0; font-size: 12px; color: #667570;">If you did not request this reset, no change has been made to your account.</p>
    </div>
  `;

  if (status.provider === 'resend') {
    const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: status.fromAddress,
          to: [payload.toEmail],
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });
      if (!response.ok) {
        return {
          ok: false,
          provider: 'resend',
          error: `Email delivery rejected by provider (HTTP ${response.status}).`,
        };
      }
      return { ok: true, provider: 'resend' };
    } catch (err) {
      return {
        ok: false,
        provider: 'resend',
        error: err instanceof Error ? err.message : 'Unable to reach email delivery service.',
      };
    }
  }

  // SMTP transport
  const port = Number(process.env.SMTP_PORT || 587);
  const secureRaw = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure = secureRaw === 'true' || secureRaw === '1' || port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST?.trim(),
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
    await transporter.sendMail({
      from: status.fromAddress,
      to: payload.toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return { ok: true, provider: 'smtp' };
  } catch (err) {
    return {
      ok: false,
      provider: 'smtp',
      error: err instanceof Error ? err.message : 'SMTP delivery failed.',
    };
  }
}
