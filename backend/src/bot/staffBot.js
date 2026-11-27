/*
 * Staff features of the Telegram bot.
 *
 *  /start link_<code>  — attaches the sender's Telegram account to a staff profile
 *                        (the code comes from Settings → Telegram in the dashboard, valid 10 min)
 *  /admin              — opens the dashboard inside Telegram (linked staff only)
 *  /add                — ADMIN only: step-by-step product creation; "Joylash" publishes it
 *                        on the website and, if TELEGRAM_CHANNEL_ID is set, in the channel
 *  /start p_<slug>     — customers arriving from a channel post get a button to that product
 *  /today, /week       — SUPER_ADMIN only: daily / weekly statistics on demand
 *                        (also sent automatically, see services/reportService.js)
 *
 * Permissions are re-checked on every message: the Telegram account must be linked to an
 * ACTIVE staff profile, and only the ADMIN role may create products (Super Admin is read-only).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Markup } = require('telegraf');
const env = require('../config/env');
const User = require('../models/User');
const Product = require('../models/Product');
const Category = require('../models/Category');
const { ROLES, ACTIONS } = require('../utils/constants');
const { uniqueSlug, ApiError } = require('../utils/helpers');
const { logActivity } = require('../services/activityService');
const { money } = require('../services/telegramService');

const isHttps = (url) => /^https:\/\//.test(url || '');
const esc = (s) => String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const site = (p = '') => `${env.webAppUrl.replace(/\/$/, '')}${p}`;

const SIZE_PRESETS = {
  clothes: ['S', 'M', 'L', 'XL', 'XXL'],
  pants: ['30', '32', '34', '36', '38'],
  shoes: ['40', '41', '42', '43', '44', '45'],
  one: ['Standart'],
};
const COLORS = {
  Qora: '#1F1F1F',
  Oq: '#F2F2EE',
  "To'q ko'k": '#1F2A44',
  Kulrang: '#8E9196',
  Bej: '#D9C9A9',
  Jigarrang: '#6B4A30',
  "Ko'k": '#3F628F',
  Bordo: '#6E1F2C',
  Xaki: '#6A6B45',
  Yashil: '#2F4F3B',
};
const MAX_PHOTOS = 8;

// Every message is shown in the staff member's dashboard language (Uzbek or Russian).
const L = (staff, uz, ru) => (staff?.lang === 'ru' ? ru : uz);

async function findStaff(ctx) {
  if (!ctx.from) return null;
  return User.findOne({ staffTelegramId: String(ctx.from.id), role: { $in: [ROLES.ADMIN, ROLES.SUPER_ADMIN] } });
}

function panelKeyboard(staff) {
  const rows = [];
  if (isHttps(env.webAppUrl)) rows.push([Markup.button.webApp(L(staff, '🗂 Boshqaruv paneli', '🗂 Панель управления'), site('/staff/login'))]);
  if (staff.role === ROLES.ADMIN) rows.push([Markup.button.callback(L(staff, "➕ Mahsulot qo'shish", '➕ Добавить товар'), 'wz:start')]);
  if (staff.role === ROLES.SUPER_ADMIN) {
    rows.push([Markup.button.callback(L(staff, '📊 Bugungi statistika', '📊 За сегодня'), 'rp:daily'), Markup.button.callback(L(staff, '📈 Haftalik', '📈 За неделю'), 'rp:weekly')]);
  }
  return Markup.inlineKeyboard(rows);
}

// ───────────────────────────── Linking ─────────────────────────────

async function handleLink(ctx, code) {
  const user = await User.findOne({ telegramLinkCode: code }).select('+telegramLinkCode +telegramLinkExpires');
  if (!user || !user.telegramLinkExpires || user.telegramLinkExpires < new Date() || ![ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(user.role)) {
    return ctx.reply("❌ Havola eskirgan yoki noto'g'ri. Panelda Sozlamalar → Telegram bo'limidan yangisini oling.\n❌ Ссылка устарела. Получите новую в Настройки → Telegram.");
  }
  if (!user.isActive) return ctx.reply("❌ Hisob o'chirib qo'yilgan. / Аккаунт отключён.");
  const telegramId = String(ctx.from.id);
  // One Telegram account can belong to one staff profile only.
  await User.updateMany({ staffTelegramId: telegramId, _id: { $ne: user._id } }, { $unset: { staffTelegramId: 1, staffTelegramUsername: 1 } });
  user.staffTelegramId = telegramId;
  user.staffTelegramUsername = ctx.from.username || '';
  user.telegramLinkCode = undefined;
  user.telegramLinkExpires = undefined;
  await user.save();
  const isSuper = user.role === ROLES.SUPER_ADMIN;
  const role = isSuper ? L(user, 'Super admin', 'Супер-админ') : L(user, 'Admin', 'Админ');
  const extra = isSuper
    ? L(user, `📊 Har kuni kechqurun (${env.reportTime}) kunlik, har haftada haftalik statistika keladi. Istalgan payt: /today, /week`, `📊 Каждый вечер (${env.reportTime}) — дневная статистика, раз в неделю — недельная. В любой момент: /today, /week`)
    : L(user, '🛍 Yangi buyurtmalar shu yerga keladi.', '🛍 Новые заказы будут приходить сюда.');
  return ctx.reply(
    L(user, `✅ Telegram hisobingiz ulandi.\n\n👤 ${user.fullName} — ${role}\n\nEndi panelga shu yerdan parolsiz kirasiz.\n${extra}`, `✅ Telegram привязан.\n\n👤 ${user.fullName} — ${role}\n\nТеперь вы входите в панель отсюда без пароля.\n${extra}`),
    panelKeyboard(user)
  );
}

// ───────────────────────────── Product wizard ─────────────────────────────

const STEPS = ['photos', 'name', 'description', 'price', 'sale', 'category', 'sizes', 'color', 'stock', 'confirm'];

const wizardKeyboard = (staff, extra = []) => Markup.inlineKeyboard([...extra, [Markup.button.callback(L(staff, '✖️ Bekor qilish', '✖️ Отмена'), 'wz:cancel')]]);

async function ask(ctx, staff) {
  const w = ctx.session.wizard;
  const n = STEPS.indexOf(w.step) + 1;
  const head = `<b>${L(staff, 'Yangi mahsulot', 'Новый товар')} · ${n}/${STEPS.length}</b>\n\n`;
  const send = (text, keyboard) => ctx.reply(head + text, { parse_mode: 'HTML', ...keyboard });
  switch (w.step) {
    case 'photos':
      return send(
        L(staff, `📸 Mahsulot rasmlarini yuboring (1–${MAX_PHOTOS} ta). Faqat mahsulotning o'zi tushgan rasmlar.\nYuborib bo'lgach «Tayyor» ni bosing.`, `📸 Отправьте фото товара (1–${MAX_PHOTOS}). Только сам товар.\nЗатем нажмите «Готово».`),
        wizardKeyboard(staff, [[Markup.button.callback(L(staff, '✅ Tayyor', '✅ Готово'), 'wz:photos-done')]])
      );
    case 'name':
      return send(L(staff, "✏️ Mahsulot nomini yozing.\nMasalan: <i>Oksford ko'ylak «Oxford Classic»</i>", '✏️ Напишите название товара.'), wizardKeyboard(staff));
    case 'description':
      return send(L(staff, "📝 Tavsif yozing: matosi, tarkibi, parvarishi…", '📝 Напишите описание: ткань, состав, уход…'), wizardKeyboard(staff, [[Markup.button.callback(L(staff, "⏭ O'tkazib yuborish", '⏭ Пропустить'), 'wz:skip')]]));
    case 'price':
      return send(L(staff, "💰 Narxini yozing (so'm). Masalan: <code>329000</code>", '💰 Укажите цену (сум). Например: <code>329000</code>'), wizardKeyboard(staff));
    case 'sale':
      return send(
        L(staff, `🏷 Chegirmadagi narxni yozing (${money(w.data.price)} dan kam).\nChegirma bo'lmasa «Chegirmasiz» ni bosing.`, `🏷 Цена со скидкой (меньше ${money(w.data.price)}).\nЕсли скидки нет — «Без скидки».`),
        wizardKeyboard(staff, [[Markup.button.callback(L(staff, '➖ Chegirmasiz', '➖ Без скидки'), 'wz:skip')]])
      );
    case 'category': {
      const categories = await Category.find({ isActive: true }).sort({ order: 1, name: 1 }).select('name').lean();
      const rows = [];
      for (let i = 0; i < categories.length; i += 2) rows.push(categories.slice(i, i + 2).map((c) => Markup.button.callback(c.name, `wz:cat:${c._id}`)));
      return send(L(staff, '📂 Kategoriyani tanlang:', '📂 Выберите категорию:'), wizardKeyboard(staff, rows));
    }
    case 'sizes':
      return send(
        L(staff, "📏 O'lchamlarni tanlang yoki o'zingiz yozing (vergul bilan): <code>S, M, L</code>", '📏 Выберите размеры или напишите через запятую: <code>S, M, L</code>'),
        wizardKeyboard(staff, [
          [Markup.button.callback('S · M · L · XL · XXL', 'wz:size:clothes'), Markup.button.callback('30 – 38', 'wz:size:pants')],
          [Markup.button.callback('40 – 45', 'wz:size:shoes'), Markup.button.callback(L(staff, "Yagona o'lcham", 'Один размер'), 'wz:size:one')],
        ])
      );
    case 'color': {
      const names = Object.keys(COLORS);
      const rows = [];
      for (let i = 0; i < names.length; i += 3) rows.push(names.slice(i, i + 3).map((name) => Markup.button.callback(name, `wz:color:${i + names.slice(i, i + 3).indexOf(name)}`)));
      return send(L(staff, '🎨 Rangini tanlang yoki nomini yozing:', '🎨 Выберите цвет или напишите название:'), wizardKeyboard(staff, rows));
    }
    case 'stock':
      return send(L(staff, `📦 Har bir o'lchamdan nechta bor? (${w.data.sizes.join(', ')})\nSon yozing, masalan: <code>10</code>`, `📦 Сколько штук каждого размера? (${w.data.sizes.join(', ')})\nНапример: <code>10</code>`), wizardKeyboard(staff));
    case 'confirm':
      return sendPreview(ctx, staff);
    default:
      return null;
  }
}

function caption(data, categoryName, staff, { forChannel = false } = {}) {
  const lines = [`<b>${esc(data.name)}</b>`, ''];
  if (data.oldPrice) {
    const pct = Math.round((1 - data.price / data.oldPrice) * 100);
    lines.push(`💰 <b>${money(data.price)}</b>  <s>${money(data.oldPrice)}</s>  🔥 −${pct}%`);
  } else lines.push(`💰 <b>${money(data.price)}</b>`);
  lines.push(`📂 ${esc(categoryName)}`, `📏 ${esc(data.sizes.join(', '))}`, `🎨 ${esc(data.color.name)}`);
  if (!forChannel) lines.push(`📦 ${L(staff, `Har o'lchamdan ${data.stock} dona`, `По ${data.stock} шт. каждого размера`)}`);
  if (data.description) lines.push('', esc(data.description.length > 600 ? `${data.description.slice(0, 600)}…` : data.description));
  return lines.join('\n');
}

async function sendPreview(ctx, staff) {
  const { data } = ctx.session.wizard;
  const category = await Category.findById(data.category).select('name').lean();
  const text = `👀 <b>${L(staff, 'Tekshiring', 'Проверьте')}</b>\n\n${caption(data, category?.name || '—', staff)}\n\n${L(staff, `🖼 ${data.photos.length} ta rasm`, `🖼 Фото: ${data.photos.length}`)}`;
  const channelNote = env.channelId ? L(staff, "\n\n«Joylash» bosilganda mahsulot saytga va kanalga chiqadi.", '\n\nПосле «Опубликовать» товар появится на сайте и в канале.') : L(staff, "\n\n«Joylash» bosilganda mahsulot saytga chiqadi.", '\n\nПосле «Опубликовать» товар появится на сайте.');
  return ctx.replyWithPhoto(data.photos[0], {
    caption: (text + channelNote).slice(0, 1024),
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback(L(staff, '🚀 Joylash', '🚀 Опубликовать'), 'wz:publish')], [Markup.button.callback(L(staff, '✖️ Bekor qilish', '✖️ Отмена'), 'wz:cancel')]]),
  });
}

async function next(ctx, staff, step) {
  ctx.session.wizard.step = step;
  return ask(ctx, staff);
}

const parseMoney = (text) => {
  const n = Number(String(text).replace(/[^\d]/g, ''));
  return Number.isFinite(n) && n > 0 && n <= 1e9 ? n : null;
};

/** Downloads Telegram photos into backend/uploads/images and returns their public paths. */
async function downloadPhotos(telegram, fileIds) {
  const dir = path.join(env.uploadsDir, 'images');
  fs.mkdirSync(dir, { recursive: true });
  const urls = [];
  for (const fileId of fileIds) {
    // eslint-disable-next-line no-await-in-loop
    const link = await telegram.getFileLink(fileId);
    // eslint-disable-next-line no-await-in-loop
    const res = await fetch(link.href);
    if (!res.ok) throw new Error(`photo download failed (${res.status})`);
    // eslint-disable-next-line no-await-in-loop
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > 10 * 1024 * 1024) throw new Error('photo is too large');
    const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.jpg`;
    fs.writeFileSync(path.join(dir, name), buffer);
    urls.push(`/uploads/images/${name}`);
  }
  return urls;
}

async function publish(ctx, staff) {
  const { parseProductPayload } = require('../controllers/productController');
  const { data } = ctx.session.wizard;
  await ctx.reply(L(staff, '⏳ Joylanmoqda…', '⏳ Публикуем…'));

  const images = await downloadPhotos(ctx.telegram, data.photos);
  const body = {
    name: data.name,
    description: data.description || '',
    category: data.category,
    price: data.price,
    oldPrice: data.oldPrice || 0,
    images,
    sizes: data.sizes,
    colors: [data.color],
    variants: data.sizes.map((size) => ({ size, color: data.color.name, stock: data.stock })),
    isActive: true,
    isFeatured: false,
  };
  // Same validation as the dashboard's product form.
  const payload = await parseProductPayload(body, null);
  const product = await Product.create({ ...payload, slug: await uniqueSlug(Product, payload.name) });
  await logActivity(staff, ACTIONS.PRODUCT_CREATED, `Created product "${product.name}" (Telegram bot)`, { type: 'PRODUCT', id: product._id, label: product.name });
  ctx.session.wizard = null;

  const category = await Category.findById(product.category).select('name').lean();
  let channelLine = '';
  if (env.channelId) {
    try {
      const me = await ctx.telegram.getMe();
      const post = await ctx.telegram.sendPhoto(env.channelId, data.photos[0], {
        caption: caption({ ...data, price: product.price, oldPrice: product.oldPrice }, category?.name || '', staff, { forChannel: true }).slice(0, 1024),
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([[Markup.button.url('🛍 Sotib olish · Купить', `https://t.me/${me.username}?start=p_${product.slug}`)]]),
      });
      const chat = post.chat.username ? `https://t.me/${post.chat.username}/${post.message_id}` : '';
      channelLine = `\n📣 ${L(staff, 'Kanalga joylandi', 'Опубликовано в канале')}${chat ? `: ${chat}` : ''}`;
    } catch (err) {
      channelLine = `\n⚠️ ${L(staff, "Kanalga joylab bo'lmadi", 'Не удалось опубликовать в канале')}: ${esc(err.description || err.message)}`;
    }
  }
  const buttons = isHttps(env.webAppUrl) ? Markup.inlineKeyboard([[Markup.button.webApp(L(staff, "👀 Saytda ko'rish", '👀 Открыть на сайте'), site(`/product/${product.slug}`))], [Markup.button.callback(L(staff, "➕ Yana qo'shish", '➕ Добавить ещё'), 'wz:start')]]) : {};
  return ctx.reply(`✅ <b>${L(staff, 'Mahsulot joylandi!', 'Товар опубликован!')}</b>\n\n${esc(product.name)} — ${money(product.price)}\n🌐 ${L(staff, 'Saytda', 'На сайте')}: ${site(`/product/${product.slug}`)}${channelLine}`, { parse_mode: 'HTML', ...buttons });
}

// ───────────────────────────── Registration ─────────────────────────────

function registerStaffHandlers(bot) {
  // Loads the linked staff profile for every update coming from a private chat.
  bot.use(async (ctx, nextMw) => {
    ctx.staff = ctx.chat?.type === 'private' ? await findStaff(ctx) : null;
    return nextMw();
  });

  const requireAdmin = async (ctx) => {
    const staff = ctx.staff;
    if (!staff) {
      await ctx.reply("Bu bo'lim faqat xodimlar uchun. Panelda Sozlamalar → Telegram orqali hisobingizni ulang.\nЭтот раздел только для сотрудников.");
      return null;
    }
    if (!staff.isActive) {
      await ctx.reply(L(staff, "Hisobingiz o'chirib qo'yilgan.", 'Ваш аккаунт отключён.'));
      return null;
    }
    if (staff.role !== ROLES.ADMIN) {
      await ctx.reply(L(staff, "Mahsulot qo'shish faqat oddiy admin uchun. Super admin faqat ko'radi.", 'Добавлять товары может только админ. Супер-админ — только просмотр.'));
      return null;
    }
    return staff;
  };

  bot.command('admin', async (ctx) => {
    if (!ctx.staff || !ctx.staff.isActive) return ctx.reply("Bu bo'lim faqat xodimlar uchun. / Только для сотрудников.");
    const s = ctx.staff;
    return ctx.reply(L(s, `👋 ${s.fullName}, xush kelibsiz!`, `👋 ${s.fullName}, добро пожаловать!`), panelKeyboard(s));
  });

  // Super Admin: statistics on demand (the same reports are also sent automatically every evening / week).
  const sendStats = async (ctx, kind) => {
    const s = ctx.staff;
    if (!s || !s.isActive || s.role !== ROLES.SUPER_ADMIN) return ctx.reply("Statistika faqat super admin uchun. / Статистика только для супер-админа.");
    const { collect, render, reportKeyboard } = require('../services/reportService');
    const lang = s.lang === 'ru' ? 'ru' : 'uz';
    const data = await collect(kind);
    return ctx.reply(render(data, lang), { parse_mode: 'HTML', ...reportKeyboard(lang) });
  };
  bot.command(['today', 'bugun'], (ctx) => sendStats(ctx, 'daily'));
  bot.command(['week', 'hafta'], (ctx) => sendStats(ctx, 'weekly'));
  bot.action(/^rp:(daily|weekly)$/, async (ctx) => {
    await ctx.answerCbQuery().catch(() => {});
    return sendStats(ctx, ctx.match[1]);
  });

  const startWizard = async (ctx) => {
    const staff = await requireAdmin(ctx);
    if (!staff) return null;
    ctx.session.wizard = { step: 'photos', data: { photos: [] } };
    return ask(ctx, staff);
  };
  bot.command('add', startWizard);
  bot.action('wz:start', async (ctx) => {
    await ctx.answerCbQuery();
    return startWizard(ctx);
  });
  bot.command('cancel', async (ctx) => {
    ctx.session.wizard = null;
    return ctx.reply(L(ctx.staff, 'Bekor qilindi.', 'Отменено.'));
  });

  bot.on('photo', async (ctx, nextMw) => {
    const w = ctx.session?.wizard;
    if (!w || w.step !== 'photos') return nextMw();
    const staff = await requireAdmin(ctx);
    if (!staff) return null;
    if (w.data.photos.length >= MAX_PHOTOS) return null;
    const photo = ctx.message.photo[ctx.message.photo.length - 1]; // largest size
    w.data.photos.push(photo.file_id);
    // Albums arrive as several messages — answer once per album.
    const group = ctx.message.media_group_id;
    if (group && w.lastGroup === group) return null;
    w.lastGroup = group;
    return ctx.reply(L(staff, `🖼 Rasm qabul qilindi. Yana yuborishingiz yoki «Tayyor» ni bosishingiz mumkin.`, '🖼 Фото получено. Отправьте ещё или нажмите «Готово».'), Markup.inlineKeyboard([[Markup.button.callback(L(staff, '✅ Tayyor', '✅ Готово'), 'wz:photos-done')]]));
  });

  bot.on('text', async (ctx, nextMw) => {
    const w = ctx.session?.wizard;
    if (!w || ctx.message.text.startsWith('/')) return nextMw();
    const staff = await requireAdmin(ctx);
    if (!staff) return null;
    const text = ctx.message.text.trim();
    const d = w.data;
    switch (w.step) {
      case 'photos':
        return ctx.reply(L(staff, '📸 Iltimos, rasm yuboring yoki «Tayyor» ni bosing.', '📸 Отправьте фото или нажмите «Готово».'));
      case 'name':
        if (text.length < 2 || text.length > 140) return ctx.reply(L(staff, "Nom 2–140 belgidan iborat bo'lsin.", 'Название: 2–140 символов.'));
        d.name = text;
        return next(ctx, staff, 'description');
      case 'description':
        d.description = text.slice(0, 4000);
        return next(ctx, staff, 'price');
      case 'price': {
        const price = parseMoney(text);
        if (!price) return ctx.reply(L(staff, "Narxni son bilan yozing, masalan: 329000", 'Укажите цену числом, например: 329000'));
        d.price = price;
        return next(ctx, staff, 'sale');
      }
      case 'sale': {
        const sale = parseMoney(text);
        if (!sale || sale >= d.price) return ctx.reply(L(staff, `Chegirmali narx ${money(d.price)} dan kam bo'lishi kerak.`, `Цена со скидкой должна быть меньше ${money(d.price)}.`));
        d.oldPrice = d.price;
        d.price = sale;
        return next(ctx, staff, 'category');
      }
      case 'sizes': {
        const sizes = [...new Set(text.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean))].slice(0, 15);
        if (!sizes.length) return ctx.reply(L(staff, "O'lchamlarni vergul bilan yozing: S, M, L", 'Напишите размеры через запятую: S, M, L'));
        d.sizes = sizes;
        return next(ctx, staff, 'color');
      }
      case 'color':
        if (text.length > 40) return ctx.reply(L(staff, 'Rang nomi juda uzun.', 'Слишком длинное название.'));
        d.color = { name: text, hex: COLORS[text] || '#8E9196' };
        return next(ctx, staff, 'stock');
      case 'stock': {
        const stock = Number(text.replace(/[^\d]/g, ''));
        if (!Number.isInteger(stock) || text.replace(/[^\d]/g, '') === '' || stock > 10000) return ctx.reply(L(staff, 'Sonni yozing, masalan: 10', 'Укажите число, например: 10'));
        d.stock = stock;
        return next(ctx, staff, 'confirm');
      }
      default:
        return ctx.reply(L(staff, 'Quyidagi tugmalardan birini tanlang.', 'Выберите один из вариантов кнопками.'));
    }
  });

  bot.action(/^wz:(.+)$/, async (ctx) => {
    const action = ctx.match[1];
    await ctx.answerCbQuery().catch(() => {});
    if (action === 'start') return null; // handled above
    const w = ctx.session?.wizard;
    const staff = await requireAdmin(ctx);
    if (!staff) return null;
    if (action === 'cancel') {
      ctx.session.wizard = null;
      return ctx.reply(L(staff, "✖️ Bekor qilindi. Qaytadan boshlash: /add", '✖️ Отменено. Начать заново: /add'));
    }
    if (!w) return ctx.reply(L(staff, "Bu jarayon tugagan. Yangi mahsulot: /add", 'Этот процесс завершён. Новый товар: /add'));
    const d = w.data;
    if (action === 'photos-done' && w.step === 'photos') {
      if (!d.photos.length) return ctx.reply(L(staff, 'Kamida bitta rasm yuboring.', 'Отправьте хотя бы одно фото.'));
      return next(ctx, staff, 'name');
    }
    if (action === 'skip' && w.step === 'description') return next(ctx, staff, 'price');
    if (action === 'skip' && w.step === 'sale') return next(ctx, staff, 'category');
    if (action.startsWith('cat:') && w.step === 'category') {
      const category = await Category.findById(action.slice(4)).select('_id').lean();
      if (!category) return ctx.reply(L(staff, 'Kategoriya topilmadi.', 'Категория не найдена.'));
      d.category = String(category._id);
      return next(ctx, staff, 'sizes');
    }
    if (action.startsWith('size:') && w.step === 'sizes' && SIZE_PRESETS[action.slice(5)]) {
      d.sizes = SIZE_PRESETS[action.slice(5)];
      return next(ctx, staff, 'color');
    }
    if (action.startsWith('color:') && w.step === 'color') {
      const name = Object.keys(COLORS)[Number(action.slice(6))];
      if (!name) return null;
      d.color = { name, hex: COLORS[name] };
      return next(ctx, staff, 'stock');
    }
    if (action === 'publish' && w.step === 'confirm') {
      try {
        return await publish(ctx, staff);
      } catch (err) {
        const message = err instanceof ApiError ? err.message : err.message || 'error';
        return ctx.reply(`⚠️ ${L(staff, "Joylab bo'lmadi", 'Не удалось опубликовать')}: ${esc(message)}`, { parse_mode: 'HTML' });
      }
    }
    return null;
  });
}

/** /start payloads handled before the normal welcome message. Returns true when handled. */
async function handleStartPayload(ctx) {
  const payload = ctx.startPayload || '';
  if (payload.startsWith('link_')) {
    await handleLink(ctx, payload.slice(5));
    return true;
  }
  if (payload.startsWith('p_') && isHttps(env.webAppUrl)) {
    const product = await Product.findOne({ slug: payload.slice(2), isActive: true }).select('name slug price').lean();
    if (product) {
      await ctx.reply(`🛍 <b>${esc(product.name)}</b>\n💰 ${money(product.price)}`, { parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.webApp("Mahsulotni ochish · Открыть", site(`/product/${product.slug}`))]]) });
      return true;
    }
  }
  return false;
}

module.exports = { registerStaffHandlers, handleStartPayload };
