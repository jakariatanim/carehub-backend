import nodemailer from 'nodemailer';
import { config } from '../../shared/config.js';

export function isEmailOtpConfigured(): boolean {
  return Boolean(config.gmailUser && config.gmailAppPassword);
}

export async function sendPasswordResetOtpEmail(params: {
  toEmail: string;
  toName: string;
  otp: string;
  lang: 'bn' | 'en';
}): Promise<{ ok: boolean }> {
  if (!isEmailOtpConfigured()) {
    return { ok: false };
  }

  const isBn = params.lang === 'bn';
  const subject = isBn
    ? 'CareHub পাসওয়ার্ড রিসেট কোড (OTP)'
    : 'CareHub Password Reset Code (OTP)';

  const textContent = isBn
    ? `প্রিয় ${params.toName},\n\nআপনার CareHub পাসওয়ার্ড রিসেট করার ৬-সংখ্যার কোড: ${params.otp}\nএই কোডটি ১০ মিনিটের জন্য কার্যকর থাকবে।\n\nআপনি এই অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন।\n— CareHub`
    : `Hello ${params.toName},\n\nYour 6-digit CareHub password reset code is: ${params.otp}\nThis code will expire in 10 minutes.\n\nIf you did not request this, please ignore this email.\n— CareHub`;

  const htmlContent = `
<!doctype html>
<html lang="${isBn ? 'bn' : 'en'}">
  <body style="font-family: Arial, sans-serif; background: #f2f5fa; margin: 0; padding: 24px; color: #0b1220;">
    <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #d5dbe6; border-radius: 16px; padding: 28px;">
      <p style="margin: 0 0 8px; font-size: 13px; font-weight: 700; color: #066f51; letter-spacing: 0.02em;">CareHub</p>
      <h1 style="margin: 0 0 12px; font-size: 20px; color: #24296f;">${
        isBn ? 'পাসওয়ার্ড রিসেট কোড' : 'Password Reset Code'
      }</h1>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6; color: #475569;">
        ${
          isBn
            ? `প্রিয় ${escapeHtml(params.toName)}, নিচের ৬-সংখ্যার কোডটি ব্যবহার করে নতুন পাসওয়ার্ড সেট করুন। কোডটির মেয়াদ ১০ মিনিট।`
            : `Hello ${escapeHtml(params.toName)}, use the 6-digit code below to set a new password. It expires in 10 minutes.`
        }
      </p>
      <div style="margin: 0 0 20px; padding: 16px; text-align: center; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 12px;">
        <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #24296f;">${params.otp}</span>
      </div>
      <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748b;">
        ${
          isBn
            ? 'আপনি এই অনুরোধ না করে থাকলে অনুগ্রহ করে ইমেইলটি উপেক্ষা করুন। এই কোডটি কারও সাথে শেয়ার করবেন না।'
            : 'If you did not request a password reset, please ignore this email. Do not share this code with anyone.'
        }
      </p>
    </div>
  </body>
</html>`.trim();

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: config.gmailUser,
        pass: config.gmailAppPassword,
      },
    });

    await transporter.sendMail({
      from: `"${config.gmailSenderName || 'CareHub'}" <${config.gmailUser}>`,
      to: params.toEmail,
      subject,
      text: textContent,
      html: htmlContent,
    });

    return { ok: true };
  } catch {
    return { ok: false };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
