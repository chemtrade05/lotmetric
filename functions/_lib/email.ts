import type { Env } from './env';

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
}

async function sendViaResend(env: Env, params: SendEmailParams): Promise<boolean> {
  if (!env.RESEND_API_KEY) {
    return false;
  }
  try {
    const from = env.RESEND_FROM || 'LotMetric <noreply@lotmetric.trade>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendVerificationEmail(
  env: Env,
  to: string,
  nickname: string,
  verifyUrl: string,
  locale: 'ru' | 'en' = 'en',
): Promise<boolean> {
  const isRu = locale === 'ru';
  const subject = isRu
    ? 'Подтвердите email в LotMetric'
    : 'Verify your LotMetric email';
  const html = isRu
    ? `<div style="font-family:sans-serif;background:#0b0912;color:#f3f0fa;padding:24px;border-radius:12px;">
        <h2 style="margin:0 0 12px;">Добро пожаловать в LotMetric, ${nickname}!</h2>
        <p style="color:#b8aed4;">Нажмите на кнопку ниже, чтобы подтвердить почту и включить защиту аккаунта и восстановление пароля.</p>
        <p style="margin:24px 0;"><a href="${verifyUrl}" style="background:#8b6ce8;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Подтвердить email</a></p>
        <p style="color:#7c729b;font-size:12px;">Ссылка действительна 24 часа. Если вы не регистрировались в LotMetric, просто проигнорируйте это письмо.</p>
      </div>`
    : `<div style="font-family:sans-serif;background:#0b0912;color:#f3f0fa;padding:24px;border-radius:12px;">
        <h2 style="margin:0 0 12px;">Welcome to LotMetric, ${nickname}!</h2>
        <p style="color:#b8aed4;">Click the button below to verify your email address for password recovery and Pro billing.</p>
        <p style="margin:24px 0;"><a href="${verifyUrl}" style="background:#8b6ce8;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Verify email</a></p>
        <p style="color:#7c729b;font-size:12px;">This link expires in 24 hours. If you did not create a LotMetric account, you can safely ignore this message.</p>
      </div>`;

  return sendViaResend(env, { to, subject, html });
}

export async function sendPasswordResetEmail(
  env: Env,
  to: string,
  resetUrl: string,
  locale: 'ru' | 'en' = 'en',
): Promise<boolean> {
  const isRu = locale === 'ru';
  const subject = isRu
    ? 'Сброс пароля LotMetric'
    : 'Reset your LotMetric password';
  const html = isRu
    ? `<div style="font-family:sans-serif;background:#0b0912;color:#f3f0fa;padding:24px;border-radius:12px;">
        <h2 style="margin:0 0 12px;">Сброс пароля</h2>
        <p style="color:#b8aed4;">Вы запросили смену пароля в LotMetric. Нажмите на кнопку ниже, чтобы задать новый пароль.</p>
        <p style="margin:24px 0;"><a href="${resetUrl}" style="background:#8b6ce8;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Задать новый пароль</a></p>
        <p style="color:#7c729b;font-size:12px;">Ссылка действительна 1 час. Если это были не вы, ничего делать не нужно.</p>
      </div>`
    : `<div style="font-family:sans-serif;background:#0b0912;color:#f3f0fa;padding:24px;border-radius:12px;">
        <h2 style="margin:0 0 12px;">Password Reset</h2>
        <p style="color:#b8aed4;">Click below to choose a new password for your LotMetric account.</p>
        <p style="margin:24px 0;"><a href="${resetUrl}" style="background:#8b6ce8;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Reset password</a></p>
        <p style="color:#7c729b;font-size:12px;">This link expires in 1 hour. If you did not request a reset, ignore this message.</p>
      </div>`;

  return sendViaResend(env, { to, subject, html });
}
