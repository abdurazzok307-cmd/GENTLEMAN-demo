/*
 * Telegram statistics reports for Super Admins.
 *
 *  • Daily report  — every evening at REPORT_TIME (default 22:00, Tashkent): today 00:00 → now
 *  • Weekly report — every REPORT_WEEKDAY (default Sunday) at the same time: Monday 00:00 → now
 *
 * Recipients: every active SUPER_ADMIN whose Telegram account is linked (Settings → Telegram).
 * Each report is "claimed" in StoreSettings with an atomic update before sending, so it goes out
 * exactly once per day/week even after restarts; a restart later in the evening catches up.
 * Super Admins can also ask for a report at any time with /today and /week in the bot.
 */
const env = require('../config/env');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const AdminActivity = require('../models/AdminActivity');
const StoreSettings = require('../models/StoreSettings');
const { ROLES, ORDER_STATUS, ACTIONS } = require('../utils/constants');
const { summarize, salesByCategory, productPerformance, customerStats, startOfDay, dayKey, TZ_OFFSET_MS, DAY_MS } = require('./analyticsService');
const { money, esc } = require('./telegramService');

const WEEKDAYS = {
  uz: ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'],
  ru: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'],
};
const STATUS_LABEL = {
  uz: { NEW: '🆕 Yangi', CONFIRMED: '✅ Tasdiqlangan', PROCESSING: '⚙️ Tayyorlanmoqda', SHIPPED: "🚚 Yo'lda", COMPLETED: '🏁 Yakunlangan', CANCELLED: '❌ Bekor qilingan' },
  ru: { NEW: '🆕 Новые', CONFIRMED: '✅ Подтверждённые', PROCESSING: '⚙️ В работе', SHIPPED: '🚚 В пути', COMPLETED: '🏁 Завершённые', CANCELLED: '❌ Отменённые' },
};

/** Tashkent wall-clock parts of a date. */
const local = (date) => {
  const d = new Date(date.getTime() + TZ_OFFSET_MS);
  return { day: d.toISOString().slice(0, 10), weekday: d.getUTCDay(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), hhmm: d.toISOString().slice(11, 16) };
};
const fmtDay = (date) => {
  const [y, m, d] = local(date).day.split('-');
  return `${d}.${m}.${y}`;
};

function reportTime() {
  const m = /^(\d{1,2}):(\d{2})$/.exec(env.reportTime || '');
  const h = m ? Math.min(23, Number(m[1])) : 22;
  const min = m ? Math.min(59, Number(m[2])) : 0;
  return h * 60 + min;
}

/** Period for a report that is generated at `now`. */
function period(kind, now = new Date()) {
  const todayStart = startOfDay(now);
  if (kind === 'weekly') {
    const weekday = local(now).weekday; // 0 = Sunday
    const sinceMonday = (weekday + 6) % 7;
    const start = new Date(todayStart.getTime() - sinceMonday * DAY_MS);
    return { start, end: now, prevStart: new Date(start.getTime() - 7 * DAY_MS), prevEnd: new Date(now.getTime() - 7 * DAY_MS) };
  }
  return { start: todayStart, end: now, prevStart: new Date(todayStart.getTime() - DAY_MS), prevEnd: new Date(now.getTime() - DAY_MS) };
}

const trend = (cur, prev, L) => {
  if (!prev) return cur ? `  <i>(${L('oldin 0 edi', 'было 0')})</i>` : '';
  const pct = Math.round(((cur - prev) / prev) * 1000) / 10;
  if (pct === 0) return '  <i>(=)</i>';
  return `  <i>(${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}%)</i>`;
};

async function adminActivity(start, end) {
  const rows = await AdminActivity.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end }, actionType: { $in: [ACTIONS.ORDER_STATUS_CHANGED, ACTIONS.ORDER_CANCELLED, ACTIONS.PRODUCT_CREATED, ACTIONS.PRODUCT_UPDATED] } } },
    {
      $group: {
        _id: '$admin',
        orders: { $sum: { $cond: [{ $in: ['$actionType', [ACTIONS.ORDER_STATUS_CHANGED, ACTIONS.ORDER_CANCELLED]] }, 1, 0] } },
        products: { $sum: { $cond: [{ $in: ['$actionType', [ACTIONS.PRODUCT_CREATED, ACTIONS.PRODUCT_UPDATED]] }, 1, 0] } },
      },
    },
    { $sort: { orders: -1, products: -1 } },
    { $limit: 5 },
  ]);
  const users = await User.find({ _id: { $in: rows.map((r) => r._id) }, role: ROLES.ADMIN }).select('fullName').lean();
  const names = new Map(users.map((u) => [String(u._id), u.fullName]));
  return rows.filter((r) => names.has(String(r._id))).map((r) => ({ name: names.get(String(r._id)), orders: r.orders, products: r.products }));
}

async function dailyBreakdown(start, end) {
  const rows = await Order.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: env.timezone } },
        orders: { $sum: 1 },
        revenue: { $sum: { $cond: [{ $ne: ['$status', ORDER_STATUS.CANCELLED] }, '$total', 0] } },
      },
    },
  ]);
  const map = new Map(rows.map((r) => [r._id, r]));
  const days = [];
  for (let t = start.getTime(); t <= end.getTime(); t += DAY_MS) {
    const d = new Date(t);
    const row = map.get(local(d).day);
    days.push({ date: d, orders: row ? row.orders : 0, revenue: row ? row.revenue : 0 });
  }
  return days;
}

/** Collects all numbers for one report. */
async function collect(kind, now = new Date()) {
  const p = period(kind, now);
  const settings = await StoreSettings.getMain();
  const [summary, previous, categories, products, customers, admins, lowStock, pendingTotal, days] = await Promise.all([
    summarize(p.start, p.end),
    summarize(p.prevStart, p.prevEnd),
    salesByCategory(p.start, p.end),
    productPerformance(p.start, p.end),
    customerStats(p.start, p.end),
    adminActivity(p.start, p.end),
    Product.find({ isActive: true, totalStock: { $lte: settings.lowStockThreshold } }).select('name totalStock').sort({ totalStock: 1 }).limit(5).lean(),
    Order.countDocuments({ status: { $in: [ORDER_STATUS.NEW, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PROCESSING, ORDER_STATUS.SHIPPED] } }),
    kind === 'weekly' ? dailyBreakdown(p.start, p.end) : Promise.resolve([]),
  ]);
  return { kind, ...p, summary, previous, categories, products, customers, admins, lowStock, lowStockThreshold: settings.lowStockThreshold, pendingTotal, days };
}

/** Renders a report (from collect()) as Telegram HTML. */
function render(data, lang = 'uz') {
  const L = (uz, ru) => (lang === 'ru' ? ru : uz);
  const { summary: s, previous: prev } = data;
  const weekly = data.kind === 'weekly';
  const out = [];

  if (weekly) {
    out.push(`📈 <b>${L('Haftalik hisobot', 'Недельный отчёт')}</b>${env.demoMode ? ' (DEMO)' : ''}`);
    out.push(`🗓 ${fmtDay(data.start)} – ${fmtDay(data.end)}`);
  } else {
    out.push(`📊 <b>${L('Kunlik hisobot', 'Дневной отчёт')}</b>${env.demoMode ? ' (DEMO)' : ''}`);
    out.push(`🗓 ${fmtDay(data.end)}, ${WEEKDAYS[lang === 'ru' ? 'ru' : 'uz'][local(data.end).weekday]} · 00:00 – ${local(data.end).hhmm}`);
  }
  const vs = weekly ? L("o'tgan haftaga nisbatan", 'к прошлой неделе') : L('kechagiga nisbatan', 'ко вчера');
  out.push('', `<b>${L('Asosiy ko‘rsatkichlar', 'Основные показатели')}</b> <i>(${vs})</i>`);
  out.push(`💰 ${L('Tushum', 'Выручка')}: <b>${money(s.revenue)}</b>${trend(s.revenue, prev.revenue, L)}`);
  out.push(`🧾 ${L('Buyurtmalar', 'Заказы')}: <b>${s.orders}</b>${trend(s.orders, prev.orders, L)}`);
  out.push(`📦 ${L('Sotilgan', 'Продано')}: <b>${s.unitsSold}</b> ${L('dona', 'шт.')}`);
  out.push(`🧮 ${L("O'rtacha chek", 'Средний чек')}: <b>${money(s.avgOrderValue)}</b>${trend(s.avgOrderValue, prev.avgOrderValue, L)}`);
  if (s.orders) out.push(`❌ ${L('Bekor qilish', 'Отмены')}: ${s.cancelledOrders} (${s.cancellationRate}%)`);

  if (s.orders) {
    out.push('', `<b>${L('Holat bo‘yicha', 'По статусам')}</b>`);
    Object.entries(s.byStatus)
      .filter(([, v]) => v.count > 0)
      .forEach(([status, v]) => out.push(`${STATUS_LABEL[lang === 'ru' ? 'ru' : 'uz'][status]}: ${v.count}`));
  }
  out.push(`⏳ ${L('Hozir jarayondagi jami buyurtmalar', 'Всего заказов в работе сейчас')}: <b>${data.pendingTotal}</b>`);

  if (weekly && data.days.length) {
    out.push('', `<b>${L('Kunlar bo‘yicha', 'По дням')}</b>`);
    const best = data.days.reduce((a, b) => (b.revenue > a.revenue ? b : a), data.days[0]);
    data.days.forEach((d) => {
      const name = WEEKDAYS[lang === 'ru' ? 'ru' : 'uz'][local(d.date).weekday];
      const star = best.revenue > 0 && d === best ? ' ⭐' : '';
      out.push(`• ${fmtDay(d.date).slice(0, 5)} ${name}: ${d.orders} ${L('ta', 'шт.')} · ${money(d.revenue)}${star}`);
    });
  }

  const c = data.customers;
  out.push('', `<b>${L('Mijozlar', 'Клиенты')}</b>`);
  out.push(`👥 ${L('Xarid qilganlar', 'Покупатели')}: ${c.activeCustomers} · ${L('yangi ro‘yxatdan o‘tgan', 'новых регистраций')}: ${c.newCustomers}`);
  if (c.activeCustomers) out.push(`🔁 ${L('Qayta xarid qilganlar', 'Повторные покупатели')}: ${c.returningCustomers} (${c.repeatRate}%)`);
  if (weekly && c.topCustomers.length) {
    c.topCustomers.slice(0, 3).forEach((t, i) => out.push(`${['🥇', '🥈', '🥉'][i]} ${esc(t.name)} — ${t.orders} ${L('ta buyurtma', 'зак.')} · ${money(t.spent)}`));
  }

  const top = data.products.filter((x) => x.unitsSold > 0).slice(0, weekly ? 5 : 3);
  if (top.length) {
    out.push('', `🏆 <b>${L('Eng ko‘p sotilganlar', 'Хиты продаж')}</b>`);
    top.forEach((x, i) => out.push(`${i + 1}. ${esc(x.name)} — ${x.unitsSold} ${L('dona', 'шт.')} · ${money(x.revenue)}`));
  }
  if (data.categories.length) {
    out.push('', `📂 <b>${L('Kategoriyalar', 'Категории')}</b>`);
    data.categories.slice(0, weekly ? 5 : 3).forEach((x) => out.push(`• ${esc(x.name)} — ${money(x.revenue)} (${x.share}%)`));
  }
  if (data.admins.length) {
    out.push('', `👨‍💼 <b>${L('Adminlar faolligi', 'Активность админов')}</b>`);
    data.admins.forEach((a) => out.push(`• ${esc(a.name)} — ${L('buyurtma', 'заказы')}: ${a.orders}, ${L('mahsulot', 'товары')}: ${a.products}`));
  }
  if (data.lowStock.length) {
    out.push('', `⚠️ <b>${L('Kam qolgan mahsulotlar', 'Заканчиваются')}</b> (≤ ${data.lowStockThreshold})`);
    data.lowStock.forEach((x) => out.push(`• ${esc(x.name)} — ${x.totalStock} ${L('dona', 'шт.')}`));
  }
  if (!s.orders) out.push('', `<i>${weekly ? L('Bu hafta buyurtma bo‘lmadi.', 'На этой неделе заказов не было.') : L('Bugun buyurtma bo‘lmadi.', 'Сегодня заказов не было.')}</i>`);
  return out.join('\n').slice(0, 4096);
}

function reportKeyboard(lang = 'uz') {
  if (!/^https:\/\//.test(env.webAppUrl || '')) return {};
  const { Markup } = require('telegraf');
  const url = `${env.webAppUrl.replace(/\/$/, '')}/super/analytics`;
  return Markup.inlineKeyboard([[Markup.button.webApp(lang === 'ru' ? '📊 Открыть аналитику' : "📊 Batafsil statistika", url)]]);
}

/** Sends a report to every linked, active Super Admin. Returns the number of recipients reached. */
async function sendReport(telegram, kind, now = new Date()) {
  const supers = await User.find({ role: ROLES.SUPER_ADMIN, isActive: true, staffTelegramId: { $type: 'string' } }).select('staffTelegramId lang').lean();
  if (!supers.length) return 0;
  const data = await collect(kind, now);
  let sent = 0;
  for (const u of supers) {
    const lang = u.lang === 'ru' ? 'ru' : 'uz';
    try {
      // eslint-disable-next-line no-await-in-loop
      await telegram.sendMessage(u.staffTelegramId, render(data, lang), { parse_mode: 'HTML', ...reportKeyboard(lang) });
      sent += 1;
    } catch (err) {
      console.error(`[reports] ${kind} report to ${u.staffTelegramId} failed:`, err.description || err.message);
    }
  }
  return sent;
}

// ───────────────────────────── Scheduler ─────────────────────────────

let timer = null;

async function claim(field, key) {
  const res = await StoreSettings.updateOne({ key: 'main', [field]: { $ne: key } }, { $set: { [field]: key } });
  return res.modifiedCount === 1;
}

async function tick(telegram) {
  const now = new Date();
  const t = local(now);
  if (t.minutes < reportTime()) return;
  const hasRecipients = await User.exists({ role: ROLES.SUPER_ADMIN, isActive: true, staffTelegramId: { $type: 'string' } });
  if (!hasRecipients) return; // nothing claimed -> sent as soon as a Super Admin links Telegram

  if (await claim('reportDailyKey', t.day)) {
    const n = await sendReport(telegram, 'daily', now);
    console.log(`[reports] daily report ${t.day} sent to ${n} super admin(s)`);
  }
  if (t.weekday === env.reportWeekday && (await claim('reportWeeklyKey', t.day))) {
    const n = await sendReport(telegram, 'weekly', now);
    console.log(`[reports] weekly report ${t.day} sent to ${n} super admin(s)`);
  }
}

/** Checks once a minute whether a report is due. Safe to call once per bot process. */
function startReportScheduler(telegram) {
  if (timer || !env.reportsEnabled) return;
  const run = () => tick(telegram).catch((err) => console.error('[reports] failed:', err.message));
  timer = setInterval(run, 60 * 1000);
  timer.unref?.();
  setTimeout(run, 5000).unref?.();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const m = reportTime();
  console.log(`[reports] daily at ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} (Tashkent), weekly on ${days[env.reportWeekday]}`);
}

function stopReportScheduler() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { collect, render, sendReport, reportKeyboard, startReportScheduler, stopReportScheduler, period, dayKey };
