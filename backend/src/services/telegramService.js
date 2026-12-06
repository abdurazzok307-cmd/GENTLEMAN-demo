const crypto = require('crypto');
const env = require('../config/env');

/**
 * Validates Telegram Web App `initData` exactly as described in the Telegram docs:
 *   secret = HMAC_SHA256(key = "WebAppData", message = BOT_TOKEN)
 *   hash   = HMAC_SHA256(key = secret, message = data_check_string)
 * Only a successful result may be treated as a verified Telegram identity.
 */
function validateInitData(initData, botToken, maxAgeSeconds = 24 * 60 * 60) {
  if (!initData || typeof initData !== 'string' || !botToken) return { ok: false, reason: 'missing' };

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { ok: false, reason: 'no-hash' };
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');

  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');

  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'bad-signature' };

  const authDate = Number(params.get('auth_date'));
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSeconds) return { ok: false, reason: 'expired' };

  const user = parseUser(params.get('user'));
  if (!user) return { ok: false, reason: 'no-user' };
  return { ok: true, user };
}

function parseUser(json) {
  try {
    const u = JSON.parse(json);
    if (!u || (typeof u.id !== 'number' && typeof u.id !== 'string')) return null;
    return {
      id: String(u.id),
      firstName: typeof u.first_name === 'string' ? u.first_name : '',
      lastName: typeof u.last_name === 'string' ? u.last_name : '',
      username: typeof u.username === 'string' ? u.username : '',
    };
  } catch (_) {
    return null;
  }
}

/** DEMO ONLY: reads the user out of initData WITHOUT checking the signature. */
function parseUnverifiedInitData(initData) {
  if (!initData || typeof initData !== 'string') return null;
  return parseUser(new URLSearchParams(initData).get('user'));
}

const money = (n) => `${Number(n || 0).toLocaleString('ru-RU').replace(/ /g, ' ')} so'm`;
const esc = (s) => String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const isHttps = (url) => /^https:\/\//.test(url || '');
const site = (p = '') => `${env.webAppUrl.replace(/\/$/, '')}${p}`;
const formatTime = (date) =>
  new Date(date).toLocaleString('ru-RU', { timeZone: env.timezone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Builds the "new order" text in Uzbek or Russian. */
function orderText(order, { lang = 'uz', telegramUsername = '' } = {}) {
  const L = (uz, ru) => (lang === 'ru' ? ru : uz);
  const info = order.customerInfo || {};
  const loc = info.location && info.location.lat != null ? info.location : null;
  const units = order.items.reduce((s, i) => s + i.quantity, 0);
  const lines = order.items
    .map((i) => `• ${esc(i.name)} — ${esc(i.size)} / ${esc(i.color)} × ${i.quantity} = <b>${money(i.lineTotal)}</b>`)
    .join('\n');
  const parts = [
    `🛍 <b>${L('Yangi buyurtma', 'Новый заказ')} ${esc(order.orderNumber)}</b>${env.demoMode ? ' (DEMO)' : ''}`,
    `🕒 ${formatTime(order.createdAt || Date.now())}`,
    '',
    `👤 <b>${L('Mijoz', 'Клиент')}:</b> ${esc(info.name)}`,
    `📞 <b>${L('Telefon', 'Телефон')}:</b> ${esc(info.phone)}`,
  ];
  if (telegramUsername) parts.push(`✈️ <b>Telegram:</b> @${esc(telegramUsername)}`);
  parts.push(`🏠 <b>${L('Manzil', 'Адрес')}:</b> ${esc(info.address)}`);
  if (loc) {
    const yandex = `https://yandex.uz/maps/?pt=${loc.lng},${loc.lat}&z=17&l=map`;
    const google = `https://maps.google.com/?q=${loc.lat},${loc.lng}`;
    parts.push(`📍 <b>${L('Lokatsiya', 'Локация')}:</b> <a href="${yandex}">Yandex</a> · <a href="${google}">Google</a> (<code>${loc.lat.toFixed(6)}, ${loc.lng.toFixed(6)}</code>)`);
  } else {
    parts.push(`📍 <b>${L('Lokatsiya', 'Локация')}:</b> ${L("ko'rsatilmagan", 'не указана')}`);
  }
  if (info.notes) parts.push(`📝 <b>${L('Izoh', 'Комментарий')}:</b> ${esc(info.notes)}`);
  parts.push('', `🧾 <b>${L('Mahsulotlar', 'Товары')} (${units} ${L('dona', 'шт.')}):</b>`, lines, '');
  if (order.discount > 0) parts.push(`🏷 ${L('Chegirma', 'Скидка')}: −${money(order.discount)}`);
  parts.push(`💰 <b>${L('Jami', 'Итого')}: ${money(order.total)}</b>`, `💵 ${L("To'lov: yetkazib berilganda naqd", 'Оплата: наличными при получении')}`);
  return parts.join('\n');
}

/** Inline keyboard: open the order inside the dashboard (Web App) + open the map. */
function orderKeyboard(order, { lang = 'uz', privateChat = true } = {}) {
  const { Markup } = require('telegraf');
  const L = (uz, ru) => (lang === 'ru' ? ru : uz);
  const rows = [];
  if (isHttps(env.webAppUrl)) {
    const url = site(`/admin/orders/${order._id}`);
    const label = L("👀 Yangi buyurtmani ko'rish", '👀 Открыть новый заказ');
    // Web App buttons work only in private chats; groups get a plain link.
    rows.push([privateChat ? Markup.button.webApp(label, url) : Markup.button.url(label, url)]);
  }
  const loc = order.customerInfo?.location;
  if (loc && loc.lat != null) rows.push([Markup.button.url(L('🗺 Xaritada ochish', '🗺 Открыть на карте'), `https://yandex.uz/maps/?pt=${loc.lng},${loc.lat}&z=17&l=map`)]);
  return rows.length ? Markup.inlineKeyboard(rows) : {};
}

/**
 * Sends a "new order" message to every linked, active ADMIN (and to ADMIN_CHAT_ID if set):
 * full customer details, a location pin and a button that opens the order in the dashboard.
 * Optional by design: without BOT_TOKEN it silently does nothing,
 * and a Telegram failure never affects the order itself.
 */
async function notifyNewOrder(order) {
  if (!env.botToken) return false;
  try {
    const User = require('../models/User');
    const { Telegram } = require('telegraf');
    const [admins, customer] = await Promise.all([
      User.find({ role: 'ADMIN', isActive: true, staffTelegramId: { $type: 'string' } }).select('staffTelegramId lang').lean(),
      User.findById(order.customer).select('telegramUsername').lean(),
    ]);
    const recipients = new Map(admins.map((a) => [String(a.staffTelegramId), a.lang === 'ru' ? 'ru' : 'uz']));
    if (env.adminChatId && !recipients.has(String(env.adminChatId))) recipients.set(String(env.adminChatId), 'uz');
    if (!recipients.size) return false;

    const telegram = new Telegram(env.botToken);
    const loc = order.customerInfo?.location;
    const hasLocation = loc && loc.lat != null && loc.lng != null;
    await Promise.all(
      [...recipients].map(async ([chat, lang]) => {
        try {
          const privateChat = !String(chat).startsWith('-'); // negative ids are groups/channels
          const msg = await telegram.sendMessage(chat, orderText(order, { lang, telegramUsername: customer?.telegramUsername }), {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            ...orderKeyboard(order, { lang, privateChat }),
          });
          if (hasLocation) {
            await telegram.sendLocation(chat, loc.lat, loc.lng, { reply_parameters: { message_id: msg.message_id } });
          }
        } catch (err) {
          console.error(`[telegram] order notification to ${chat} failed:`, err.description || err.message);
        }
      })
    );
    return true;
  } catch (err) {
    console.error('[telegram] order notification failed:', err.message);
    return false;
  }
}

/** Text of the "running out" alert: one line per size/colour that just reached the threshold. */
function stockAlertText(alerts, lang = 'uz') {
  const L = (uz, ru) => (lang === 'ru' ? ru : uz);
  const lines = alerts.map((a) =>
    a.left <= 0
      ? `🔴 <b>${esc(a.name)}</b> — ${esc(a.size)} / ${esc(a.color)}: <b>${L('tugadi', 'закончился')}</b>`
      : `🟠 <b>${esc(a.name)}</b> — ${esc(a.size)} / ${esc(a.color)}: <b>${L(`${a.left} dona qoldi`, `осталось ${a.left} шт.`)}</b>`
  );
  return [
    `⚠️ <b>${L('Mahsulot tugayapti', 'Товар заканчивается')}</b>`,
    '',
    ...lines,
    '',
    L("Omborni to'ldirish kerak.", 'Нужно пополнить склад.'),
  ].join('\n');
}

/** Sends the "running out" alert to the same people who get new orders. Never throws. */
async function notifyStockAlerts(alerts) {
  if (!env.botToken || !alerts || !alerts.length) return false;
  try {
    const User = require('../models/User');
    const { Telegram, Markup } = require('telegraf');
    const admins = await User.find({ role: 'ADMIN', isActive: true, staffTelegramId: { $type: 'string' } }).select('staffTelegramId lang').lean();
    const recipients = new Map(admins.map((a) => [String(a.staffTelegramId), a.lang === 'ru' ? 'ru' : 'uz']));
    if (env.adminChatId && !recipients.has(String(env.adminChatId))) recipients.set(String(env.adminChatId), 'uz');
    if (!recipients.size) return false;

    const telegram = new Telegram(env.botToken);
    await Promise.all(
      [...recipients].map(async ([chat, lang]) => {
        const L = (uz, ru) => (lang === 'ru' ? ru : uz);
        let keyboard = {};
        if (isHttps(env.webAppUrl)) {
          const label = L("📦 Omborni ochish", '📦 Открыть склад');
          const url = alerts.length === 1 ? site(`/admin/products/${alerts[0].product}/edit`) : site('/admin/inventory');
          const privateChat = !String(chat).startsWith('-');
          keyboard = Markup.inlineKeyboard([[privateChat ? Markup.button.webApp(label, url) : Markup.button.url(label, url)]]);
        }
        try {
          await telegram.sendMessage(chat, stockAlertText(alerts, lang), { parse_mode: 'HTML', ...keyboard });
        } catch (err) {
          console.error(`[telegram] stock alert to ${chat} failed:`, err.description || err.message);
        }
      })
    );
    return true;
  } catch (err) {
    console.error('[telegram] stock alert failed:', err.message);
    return false;
  }
}

module.exports = { validateInitData, parseUnverifiedInitData, notifyNewOrder, notifyStockAlerts, stockAlertText, orderText, orderKeyboard, money, esc, formatTime };
