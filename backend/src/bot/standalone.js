// Runs the Telegram bot as its own process:  npm run bot
// Use this only when RUN_BOT_IN_SERVER=false — two processes must not poll the same bot token.
const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { startBot, stopBot } = require('./bot');

async function main() {
  if (!env.botToken) {
    console.log('[bot] BOT_TOKEN is not set in backend/.env — nothing to start.');
    console.log('[bot] Create a bot with @BotFather, put the token into BOT_TOKEN and run this command again.');
    return;
  }
  if (env.runBotInServer) {
    console.warn('[bot] RUN_BOT_IN_SERVER=true: the API server also starts the bot. Set it to false when using "npm run bot".');
  }
  await connectDB(); // needed for the /orders command
  await startBot();

  const shutdown = async () => {
    stopBot();
    await disconnectDB();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[bot] Failed to start:', err.message);
  process.exit(1);
});
