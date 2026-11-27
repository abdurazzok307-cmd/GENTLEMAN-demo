const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');
const User = require('./models/User');
const { runSeed } = require('./seed/runSeed');
const { ensureDemoImages } = require('./seed/demoImages');
const { startBot, stopBot } = require('./bot/bot');

// A stray rejected promise (e.g. a Telegram call during an internet outage) must not take the store down.
process.on('unhandledRejection', (err) => console.error('[api] unhandled rejection:', err && err.message ? err.message : err));
process.on('uncaughtException', (err) => {
  // State may be broken — exit and let the supervisor (npm run demo) start a fresh process.
  console.error('[api] uncaught exception:', err);
  process.exit(1);
});

// Started by "npm run demo": exit when that supervisor disappears, so no orphan keeps port 5000 busy.
if (process.env.DEMO_SUPERVISOR_PID) {
  const parent = Number(process.env.DEMO_SUPERVISOR_PID);
  setInterval(() => {
    try {
      process.kill(parent, 0);
    } catch (_) {
      console.log('[api] demo supervisor is gone -> exiting');
      process.exit(0);
    }
  }, 10000).unref();
}

async function main() {
  await connectDB();

  if (env.autoSeed && !env.isProduction && (await User.estimatedDocumentCount()) === 0) {
    console.log('[seed] Database is empty -> creating demo data...');
    await runSeed({ reset: false, log: (msg) => console.log(`[seed] ${msg}`) });
  }
  ensureDemoImages();

  const server = app.listen(env.port, () => {
    console.log(`[api] GENTLEMAN API listening on http://localhost:${env.port}${env.demoMode ? '  (DEMO MODE)' : ''}`);
  });
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `[api] Port ${env.port} is already in use.` : err);
    process.exit(1);
  });

  if (env.runBotInServer) {
    startBot().catch((err) => console.error('[bot] failed to start:', err.message));
  }

  const shutdown = async () => {
    console.log('\n[api] Shutting down...');
    stopBot();
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[api] Failed to start:', err);
  process.exit(1);
});
