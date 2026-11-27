const { Telegraf, Markup, session } = require('telegraf');
const { registerStaffHandlers, handleStartPayload } = require('./staffBot');
const env = require('../config/env');
const Order = require('../models/Order');
const { money } = require('../services/telegramService');
const { startReportScheduler, stopReportScheduler } = require('../services/reportService');

let bot = null;
let botUsername = '';

/** Username of the running bot (used for deep links), or empty when the bot is off. */
const getBotUsername = () => botUsername;

const isHttps = (url) => /^https:\/\//.test(url || '');

const TEXT = {
  uz: {
    welcome: (name) =>
      `Assalomu alaykum, ${name}! 👋\n\n<b>GENTLEMAN</b> — erkaklar kiyimlari do'koniga xush kelibsiz.\n` +
      `Katalogni ko'rish va buyurtma berish uchun quyidagi tugmani bosing.` +
      (env.demoMode ? `\n\n<i>⚠️ DEMO rejim: haqiqiy to'lov va buyurtmalar amalga oshirilmaydi.</i>` : ''),
    open: "🛍 GENTLEMAN do'konini ochish",
    help:
      `<b>Buyruqlar</b>\n/start — botni ishga tushirish\n/store — do'konni ochish\n/help — yordam\n/id — chat ID raqamini ko'rish\n/orders — oxirgi buyurtmalar (faqat admin chati)`,
    noUrl: "Do'kon manzili hali sozlanmagan. Administrator WEB_APP_URL (https) qiymatini kiritishi kerak.",
    adminOnly: 'Bu buyruq faqat admin chati uchun.',
    noOrders: "Hozircha buyurtmalar yo'q.",
    lastOrders: '🧾 <b>Oxirgi buyurtmalar</b>',
  },
  en: {
    welcome: (name) =>
      `Hello, ${name}! 👋\n\nWelcome to <b>GENTLEMAN</b> — men's clothing store.\n` +
      `Tap the button below to browse the catalog and place an order.` +
      (env.demoMode ? `\n\n<i>⚠️ DEMO mode: no real payments or orders are processed.</i>` : ''),
    open: '🛍 Open GENTLEMAN Store',
    help:
      `<b>Commands</b>\n/start — start the bot\n/store — open the store\n/help — help\n/id — show this chat ID\n/orders — latest orders (admin chat only)`,
    noUrl: 'The store URL is not configured yet. The administrator must set WEB_APP_URL (https).',
    adminOnly: 'This command is available in the admin chat only.',
    noOrders: 'There are no orders yet.',
    lastOrders: '🧾 <b>Latest orders</b>',
  },
};

const t = (ctx) => (ctx.from && ['uz', 'ru'].includes(ctx.from.language_code) ? TEXT.uz : TEXT.en);
const esc = (s) => String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function storeKeyboard(ctx) {
  // Telegram only accepts HTTPS URLs for Web App buttons.
  if (!isHttps(env.webAppUrl)) return {};
  return Markup.inlineKeyboard([Markup.button.webApp(t(ctx).open, env.webAppUrl)]);
}

function createBot() {
  if (!env.botToken) return null;
  const instance = new Telegraf(env.botToken);
  // In-memory conversation state (the product wizard). Fine for a demo; use Redis/Mongo in production.
  instance.use(session({ defaultSession: () => ({}) }));
  registerStaffHandlers(instance);

  const sendStore = async (ctx) => {
    const name = esc(ctx.from?.first_name || 'mehmon');
    await ctx.reply(t(ctx).welcome(name), { parse_mode: 'HTML', ...storeKeyboard(ctx) });
    if (!isHttps(env.webAppUrl)) await ctx.reply(t(ctx).noUrl);
  };

  instance.start(async (ctx) => {
    if (await handleStartPayload(ctx)) return;
    await sendStore(ctx);
    if (ctx.staff?.isActive) await ctx.reply("🗂 Xodim menyusi: /admin · Меню сотрудника: /admin");
  });
  instance.command('store', sendStore);
  instance.help((ctx) => ctx.reply(t(ctx).help, { parse_mode: 'HTML', ...storeKeyboard(ctx) }));
  instance.command('id', (ctx) => ctx.reply(`Chat ID: <code>${ctx.chat.id}</code>`, { parse_mode: 'HTML' }));

  instance.command('orders', async (ctx) => {
    const inAdminChat = env.adminChatId && String(ctx.chat.id) === String(env.adminChatId);
    if (!inAdminChat && !ctx.staff?.isActive) return ctx.reply(t(ctx).adminOnly);
    const orders = await Order.find().sort({ createdAt: -1 }).limit(5).lean();
    if (!orders.length) return ctx.reply(t(ctx).noOrders);
    const lines = orders.map((o) => `• <b>${o.orderNumber}</b> — ${esc(o.customerInfo.name)} — ${money(o.total)} — ${o.status}`);
    return ctx.reply(`${t(ctx).lastOrders}\n\n${lines.join('\n')}`, { parse_mode: 'HTML' });
  });

  instance.catch((err, ctx) => console.error(`[bot] error while handling ${ctx.updateType}:`, err.message));
  return instance;
}

let restartTimer = null;
let stopped = false;

/** Retries startBot() every 15 s until it succeeds (used after a network failure). */
function scheduleRestart() {
  if (restartTimer || stopped || !env.botToken) return;
  console.log('[bot] restarting in 15 s…');
  restartTimer = setTimeout(async () => {
    restartTimer = null;
    try {
      await startBot();
    } catch (err) {
      console.error('[bot] restart failed:', err.message);
      bot = null;
      scheduleRestart();
    }
  }, 15000);
}

/** Starts long polling. Does nothing (and never throws) when BOT_TOKEN is not configured. */
async function startBot() {
  if (bot) return bot;
  stopped = false;
  bot = createBot();
  if (!bot) {
    console.log('[bot] BOT_TOKEN is not set -> Telegram bot is disabled (the store works without it).');
    return null;
  }

  try {
    await bot.telegram.setMyCommands([
      { command: 'start', description: "Botni ishga tushirish / Start" },
      { command: 'store', description: "Do'konni ochish / Open store" },
      { command: 'help', description: 'Yordam / Help' },
      { command: 'admin', description: 'Xodimlar paneli / Панель сотрудника' },
      { command: 'add', description: "Mahsulot qo'shish / Добавить товар" },
      { command: 'orders', description: 'Oxirgi buyurtmalar / Последние заказы' },
      { command: 'today', description: 'Bugungi statistika / Статистика за сегодня' },
      { command: 'week', description: 'Haftalik statistika / Статистика за неделю' },
    ]);
    if (isHttps(env.webAppUrl)) {
      await bot.telegram.setChatMenuButton({ menuButton: { type: 'web_app', text: 'GENTLEMAN', web_app: { url: env.webAppUrl } } });
    } else {
      console.warn('[bot] WEB_APP_URL is not an https:// URL -> the "Open Store" button is hidden.');
    }

    const me = await bot.telegram.getMe();
    botUsername = me.username;
  } catch (err) {
    // No internet / Telegram unreachable at start-up: keep the store running and retry.
    console.error('[bot] could not reach Telegram:', err.message);
    bot = null;
    scheduleRestart();
    return null;
  }

  // launch() resolves only when the bot stops, so it is intentionally not awaited.
  // If polling dies (internet outage, Telegram error) the bot is restarted automatically.
  const current = bot;
  current.launch({ dropPendingUpdates: true }).catch((err) => {
    console.error('[bot] stopped:', err.message);
    if (bot !== current) return; // stopBot() was called or a newer instance runs
    bot = null;
    botUsername = '';
    scheduleRestart();
  });
  startReportScheduler(bot.telegram);
  console.log(`[bot] @${botUsername} is running${env.adminChatId ? ' (order notifications enabled)' : ''}`);
  return bot;
}

/** Points the chat menu button at the current WEB_APP_URL. Returns the bot username, or '' when the bot is off. */
async function refreshWebApp() {
  if (!bot || !isHttps(env.webAppUrl)) return '';
  await bot.telegram.setChatMenuButton({ menuButton: { type: 'web_app', text: 'GENTLEMAN', web_app: { url: env.webAppUrl } } });
  return botUsername;
}

function stopBot() {
  stopped = true;
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = null;
  stopReportScheduler();
  if (!bot) return;
  try {
    bot.stop('shutdown');
  } catch (_) {
    /* bot was not running */
  }
  bot = null;
}

module.exports = { startBot, stopBot, createBot, getBotUsername, refreshWebApp };
