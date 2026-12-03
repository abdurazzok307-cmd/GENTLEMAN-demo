const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const bool = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me-please-use-a-long-random-string',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  demoMode: bool(process.env.DEMO_MODE, true),
  demoAuthEnabled: bool(process.env.DEMO_AUTH_ENABLED, true),
  // Public demo: the "Admin" / "Super admin" buttons on /staff/login work from anywhere (not only localhost).
  // Anyone with the link can then open the dashboards without a password — demo deployments only.
  demoStaffLogin: bool(process.env.DEMO_STAFF_LOGIN, false),
  autoSeed: bool(process.env.AUTO_SEED, true),

  seed: {
    superLogin: process.env.SEED_SUPERADMIN_LOGIN || 'superadmin',
    superPassword: process.env.SEED_SUPERADMIN_PASSWORD || 'Super123!',
    admin1Login: process.env.SEED_ADMIN1_LOGIN || 'admin1',
    admin1Password: process.env.SEED_ADMIN1_PASSWORD || 'Admin123!',
    admin2Login: process.env.SEED_ADMIN2_LOGIN || 'admin2',
    admin2Password: process.env.SEED_ADMIN2_PASSWORD || 'Admin123!',
    customerPassword: process.env.SEED_CUSTOMER_PASSWORD || 'Customer123!',
  },

  googleTranslateKey: process.env.GOOGLE_TRANSLATE_API_KEY || '',
  botToken: process.env.BOT_TOKEN || '',
  webAppUrl: process.env.WEB_APP_URL || '',
  adminChatId: process.env.ADMIN_CHAT_ID || '',
  // Channel where new products are announced, e.g. @gentleman_demo or -1001234567890 (the bot must be its admin).
  channelId: process.env.TELEGRAM_CHANNEL_ID || '',
  runBotInServer: bool(process.env.RUN_BOT_IN_SERVER, true),
  // Telegram statistics for Super Admins: daily at REPORT_TIME, weekly on REPORT_WEEKDAY (0 = Sunday … 6 = Saturday).
  reportsEnabled: bool(process.env.REPORTS_ENABLED, true),
  reportTime: process.env.REPORT_TIME || '22:00',
  reportWeekday: Number.isInteger(Number(process.env.REPORT_WEEKDAY)) && process.env.REPORT_WEEKDAY !== '' && process.env.REPORT_WEEKDAY !== undefined ? Math.min(6, Math.max(0, Number(process.env.REPORT_WEEKDAY))) : 0,

  // Local development database (used only when MONGODB_URI is empty).
  devDbPort: Number(process.env.DEV_DB_PORT) || 27018,
  devDbPath: path.join(__dirname, '..', '..', '.data', 'db'),
  uploadsDir: path.join(__dirname, '..', '..', 'uploads'),
  timezone: 'Asia/Tashkent',
};

env.isProduction = env.nodeEnv === 'production';

if (env.isProduction && env.jwtSecret.startsWith('dev-only')) {
  throw new Error('JWT_SECRET must be set to a strong secret in production.');
}

module.exports = env;
