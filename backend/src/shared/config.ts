import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4000),
  appEnv: process.env.APP_ENV || 'local',
  frontendOrigin: (process.env.FRONTEND_ORIGIN || 'http://localhost:3000').split(',').map((s) => s.trim()),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-jwt-secret-change-in-env-32chars',
  jwtTtl: process.env.JWT_TTL || '7d',
  inviteHmacSecret: process.env.INVITE_HMAC_SECRET || 'dev-only-invite-secret-change-in-env',
  gmailUser: process.env.GMAIL_USER || '',
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, ''),
  gmailSenderName: process.env.GMAIL_SENDER_NAME || 'CareHub',
};
