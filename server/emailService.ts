import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';

interface FirebaseLookupUser {
  localId: string;
  email?: string;
  emailVerified?: boolean;
  displayName?: string;
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

let cachedFirebaseApiKey: string | null = null;
const autoAlertCooldown = new Map<string, number>();
const testAlertCooldown = new Map<string, number>();

const AUTO_COOLDOWN_MS = 60_000;
const TEST_COOLDOWN_MS = 15_000;

function getFirebaseApiKey(): string | null {
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  if (process.env.FIREBASE_WEB_API_KEY?.trim()) {
    cachedFirebaseApiKey = process.env.FIREBASE_WEB_API_KEY.trim();
    return cachedFirebaseApiKey;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
      cachedFirebaseApiKey = parsed.apiKey.trim();
      return cachedFirebaseApiKey;
    }
  } catch {
    // Config missing or unreadable
  }
  return null;
}

export function getSmtpConfig(): SmtpConfig | null {
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  if (!user || !pass) return null;

  let host = process.env.SMTP_HOST?.trim() || '';
  if (!host && /@(gmail|googlemail)\.com$/i.test(user)) {
    host = 'smtp.gmail.com';
  }
  if (!host) return null;

  const parsedPort = Number.parseInt(process.env.SMTP_PORT?.trim() || '465', 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 465;
  const from = process.env.SMTP_FROM?.trim() || `Meet Gram AI <${user}>`;

  return {
    host,
    port,
    secure: port === 465,
    user,
    pass,
    from,
  };
}

export function isEmailConfigured(): boolean {
  return getSmtpConfig() !== null;
}

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeSafeHttpUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return null;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseLookupUser | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey || !idToken || idToken.length > 4096) return null;

  try {
    const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!response.ok) return null;

    const data = (await response.json()) as { users?: FirebaseLookupUser[] };
    const found = data.users?.[0];
    if (!found?.localId || !found.email) return null;
    return found;
  } catch {
    return null;
  }
}

export interface LoginEmailResult {
  sent: boolean;
  configured: boolean;
  skipped?: boolean;
  to?: string;
  reason?: string;
}

export async function sendLoginAlertEmail(params: {
  user: FirebaseLookupUser;
  method: string;
  userAgent: string;
  isTest?: boolean;
}): Promise<LoginEmailResult> {
  const config = getSmtpConfig();
  if (!config) {
    return {
      sent: false,
      configured: false,
      reason: 'Email sender is not configured on the server yet. Add SMTP_USER and SMTP_PASS (and SMTP_HOST if not Gmail) in Secrets.',
    };
  }

  const recipient = params.user.email?.trim();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return {
      sent: false,
      configured: true,
      reason: 'Verified account email address is unavailable.',
    };
  }

  const now = Date.now();
  const cooldownMap = params.isTest ? testAlertCooldown : autoAlertCooldown;
  const cooldownMs = params.isTest ? TEST_COOLDOWN_MS : AUTO_COOLDOWN_MS;
  const lastSent = cooldownMap.get(params.user.localId) ?? 0;
  if (now - lastSent < cooldownMs) {
    return {
      sent: false,
      configured: true,
      skipped: true,
      to: maskEmail(recipient),
      reason: params.isTest
        ? 'Please wait a few seconds before sending another test email.'
        : 'Login email already sent moments ago.',
    };
  }

  const displayName = (params.user.displayName || recipient.split('@')[0] || 'there').slice(0, 80);
  const safeMethod =
    params.method === 'google'
      ? 'Google Sign-In'
      : params.method === 'email'
        ? 'Email & Password'
        : params.isTest
          ? 'Manual Test from Settings'
          : 'Account Sign-In';

  const safeDevice = params.userAgent ? params.userAgent.slice(0, 140) : 'Web browser';
  const signedInAt = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
  const appUrl = sanitizeSafeHttpUrl(process.env.APP_URL);

  const subject = params.isTest
    ? 'Meet Gram AI — Test login notification'
    : 'New sign-in to your Meet Gram AI account';

  const plainText = [
    `Hi ${displayName},`,
    '',
    params.isTest
      ? 'This is a test notification confirming that Meet Gram AI email alerts are working for your account.'
      : 'A new sign-in was just completed on your Meet Gram AI account.',
    '',
    `Account: ${recipient}`,
    `Method: ${safeMethod}`,
    `Time (IST): ${signedInAt}`,
    `Device: ${safeDevice}`,
    appUrl ? `Open Meet Gram AI: ${appUrl}` : '',
    '',
    'If this was you, no action is needed. If you did not sign in, reset your password right away.',
    '',
    '— Meet Gram AI',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;background-color:#0f172a;color:#ffffff;">
                <span style="font-size:17px;font-weight:700;letter-spacing:-0.01em;">Meet Gram AI</span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#0f172a;">
                  ${params.isTest ? 'Login email alerts are working' : 'New sign-in to your account'}
                </h1>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
                  Hi ${escapeHtml(displayName)}, ${
                    params.isTest
                      ? 'this test message confirms that Meet Gram AI can send sign-in notifications to your inbox.'
                      : 'we noticed a new sign-in to your Meet Gram AI workspace.'
                  }
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:22px;">
                  <tr>
                    <td style="padding:14px 16px;font-size:13px;line-height:1.7;color:#334155;">
                      <div><strong>Account:</strong> ${escapeHtml(recipient)}</div>
                      <div><strong>Method:</strong> ${escapeHtml(safeMethod)}</div>
                      <div><strong>Time (IST):</strong> ${escapeHtml(signedInAt)}</div>
                      <div><strong>Device:</strong> ${escapeHtml(safeDevice)}</div>
                    </td>
                  </tr>
                </table>
                ${
                  appUrl
                    ? `<p style="margin:0 0 22px;"><a href="${escapeHtml(appUrl)}" style="display:inline-block;padding:10px 18px;background-color:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">Open Meet Gram AI</a></p>`
                    : ''
                }
                <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">
                  If this was you, no action is needed. If you do not recognize this sign-in, please reset your password immediately.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;">
                Sent automatically by Meet Gram AI
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });

  cooldownMap.set(params.user.localId, now);

  try {
    await transporter.sendMail({
      from: config.from,
      to: recipient,
      subject,
      text: plainText,
      html,
    });
    return {
      sent: true,
      configured: true,
      to: maskEmail(recipient),
    };
  } catch (err) {
    cooldownMap.delete(params.user.localId);
    console.error('Failed to send login alert email:', err instanceof Error ? err.message : 'SMTP error');
    return {
      sent: false,
      configured: true,
      reason: 'Could not send email via SMTP. Double-check SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (use a Gmail App Password).',
    };
  }
}
