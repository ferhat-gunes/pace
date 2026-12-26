import type { Env } from '../api/v1/types';

export interface SendOtpResult {
  ok: boolean;
  devCode?: string;
}

export async function sendOtpEmail(
  env: Env,
  to: string,
  code: string,
  purpose: 'login' | 'delete_account',
  isLocalHost = false,
): Promise<SendOtpResult> {
  const fromAddress = env.MAIL_FROM?.trim() || 'pace@ferhatgunes.com.tr';
  const subject =
    purpose === 'delete_account'
      ? `PACE Hesap Silme Doğrulama Kodu: ${code}`
      : `PACE Giriş Kodun: ${code}`;

  const text =
    purpose === 'delete_account'
      ? `PACE hesabını kalıcı olarak silmek için doğrulama kodun: ${code}\n\nBu kod 10 dakika geçerlidir. Bu işlemi sen yapmadıysan bu e-postayı dikkate alma.`
      : `PACE uygulamasına giriş yapmak için 6 haneli kodun: ${code}\n\nBu kod 10 dakika geçerlidir. Spam klasörünü kontrol etmeyi unutma.`;

  const html =
    purpose === 'delete_account'
      ? `<p>PACE hesabını kalıcı olarak silmek için doğrulama kodun:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;">${code}</p><p>Bu kod 10 dakika geçerlidir. Bu işlemi sen yapmadıysan bu e-postayı dikkate alma.</p>`
      : `<p>PACE uygulamasına giriş yapmak için 6 haneli kodun:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;">${code}</p><p>Bu kod 10 dakika geçerlidir. Spam klasörünü kontrol etmeyi unutma.</p>`;

  if (env.EMAIL) {
    await env.EMAIL.send({
      to,
      from: { email: fromAddress, name: 'PACE' },
      subject,
      text,
      html,
    });
    return { ok: true };
  }

  if (env.CF_ACCOUNT_ID && env.CF_EMAIL_API_TOKEN) {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/email/sending/send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.CF_EMAIL_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to,
          from: { address: fromAddress, name: 'PACE' },
          subject,
          text,
          html,
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) {
      throw new Error(`Cloudflare Email Sending failed with status ${res.status}`);
    }
    return { ok: true };
  }

  if (isLocalHost && env.ALLOW_DEV_OTP === '1') {
    console.info(`[PACE DEV OTP] purpose=${purpose} email=${to} code=${code}`);
    return { ok: true, devCode: code };
  }

  throw new Error('EMAIL_UNAVAILABLE');
}
