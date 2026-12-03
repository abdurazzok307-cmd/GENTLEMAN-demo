// Pages used by BOTH dashboards. Pass readOnly for the Super Admin: write controls are
// hidden there, and the backend rejects the corresponding requests with 403 anyway.
// All texts are Uzbek / Russian via tt(uz, ru).
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, Check, ChevronRight, Eye, EyeOff, FlaskConical, Link2, Lock, Pencil, Plus, Search, Send, ShieldCheck, Star, Trash2, Unlink, UserCog } from 'lucide-react';
import { isTelegram, tg } from '../../telegram/telegram';
import api, { errorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { useDebounced, useFetch } from '../../hooks/useFetch';
import { PageHeader, Panel, THEMES, staffTarget, usePreference } from '../../layouts/DashboardLayout';
import { Avatar, Badge, EmptyState, ErrorBox, Field, Logo, Modal, PageLoader, Pagination, StatusBadge } from '../../components/ui';
import { MapView } from '../../components/MapPicker';
import { ORDER_STATUSES, cx, formatDate, formatDateTime, formatPrice, imageUrl, nextStatuses } from '../../utils/format';

export const useBase = () => (useLocation().pathname.startsWith('/super') ? '/super' : '/admin');

export function SearchInput({ value, onChange, placeholder }) {
  return (
    <div className="flex w-full min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-3 transition focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20 sm:max-w-xs">
      <Search size={16} className="text-sub" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-10 w-full bg-transparent outline-none placeholder:text-sub/70" />
    </div>
  );
}

export const Select = ({ value, onChange, children, label }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="h-10 min-w-0 flex-1 basis-[calc(50%-0.25rem)] rounded-lg border border-line bg-surface px-3 text-ink outline-none transition focus:border-gold sm:flex-none sm:basis-auto">
    {children}
  </select>
);

/**
 * Phone layout for order tables: one tappable card per order (tables hide on small screens).
 * inset=true when placed inside a padded Panel, so rows run edge to edge like the table.
 */
export function OrderCards({ orders, base, statusLabel, tt, showCustomer = true, inset = false }) {
  return (
    <ul className={cx('divide-y divide-line md:hidden', inset && '-mx-4 sm:-mx-5')}>
      {orders.map((o) => {
        const qty = o.items ? o.items.reduce((sum, i) => sum + i.quantity, 0) : null;
        return (
          <li key={o._id}>
            <Link to={`${base}/orders/${o._id}`} className="flex items-center gap-3 px-4 py-3 transition active:bg-muted sm:px-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-bold">{o.orderNumber}</span>
                  <StatusBadge status={o.status} label={statusLabel(o.status)} />
                </div>
                {showCustomer ? (
                  <div className="mt-1 truncate text-[13px] font-medium">{o.customerInfo.name}</div>
                ) : (
                  <div className="mt-1 truncate text-[13px]">{o.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</div>
                )}
                <div className="mt-0.5 text-xs text-sub">
                  {showCustomer && o.customerInfo.phone && <span className="block">{o.customerInfo.phone}</span>}
                  {formatDateTime(o.createdAt)}
                  {qty != null && ` · ${qty} ${tt('dona', 'шт.')}`}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="whitespace-nowrap text-[14px] font-bold">{formatPrice(o.total)}</div>
              </div>
              <ChevronRight size={17} className="shrink-0 text-sub" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export const ReadOnlyNote = ({ text }) => (
  <div className="mb-4 flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-[13px] text-sub">
    <Lock size={15} className="shrink-0 text-gold-dark" /> {text}
  </div>
);

const ACTION_LABELS = {
  LOGIN: ['Tizimga kirdi', 'Вход в систему'],
  PRODUCT_CREATED: ['Mahsulot yaratildi', 'Товар создан'],
  PRODUCT_UPDATED: ['Mahsulot tahrirlandi', 'Товар изменён'],
  PRODUCT_DELETED: ["Mahsulot o'chirildi", 'Товар удалён'],
  STOCK_UPDATED: ['Ombor qoldigʻi yangilandi', 'Остаток обновлён'],
  CATEGORY_CREATED: ['Kategoriya yaratildi', 'Категория создана'],
  CATEGORY_UPDATED: ['Kategoriya tahrirlandi', 'Категория изменена'],
  CATEGORY_DELETED: ["Kategoriya o'chirildi", 'Категория удалена'],
  CATEGORY_REORDERED: ["Kategoriyalar tartibi o'zgardi", 'Порядок категорий изменён'],
  ORDER_STATUS_CHANGED: ["Buyurtma holati o'zgardi", 'Статус заказа изменён'],
  ORDER_CANCELLED: ['Buyurtma bekor qilindi', 'Заказ отменён'],
  SETTINGS_UPDATED: ["Do'kon ma'lumotlari yangilandi", 'Данные магазина обновлены'],
  PASSWORD_CHANGED: ["Parol o'zgartirildi", 'Пароль изменён'],
  ADMIN_CREATED: ['Admin yaratildi', 'Админ создан'],
  ADMIN_UPDATED: ["Admin ma'lumotlari tahrirlandi", 'Данные админа изменены'],
  ADMIN_ACTIVATED: ['Admin faollashtirildi', 'Админ активирован'],
  ADMIN_DISABLED: ["Admin o'chirib qo'yildi", 'Админ отключён'],
  ADMIN_PASSWORD_RESET: ['Admin paroli tiklandi', 'Пароль админа сброшен'],
};

/** Activity log entries are shown in the staff member's language, built from the action type. */
export function useActivityText() {
  const { tt, statusLabel } = useUi();
  const actionLabel = (type) => (ACTION_LABELS[type] ? tt(...ACTION_LABELS[type]) : type);
  const describe = (x) => {
    let detail = x.entityLabel || '';
    if (x.actionType === 'ORDER_STATUS_CHANGED') {
      const m = /(\w+) → (\w+)/.exec(x.description || '');
      if (m) detail = `${x.entityLabel}: ${statusLabel(m[1])} → ${statusLabel(m[2])}`;
    }
    if (x.actionType === 'ORDER_CANCELLED') {
      const reason = (x.description || '').split(': ').slice(1).join(': ');
      detail = reason ? `${x.entityLabel} — ${reason}` : x.entityLabel;
    }
    if (x.actionType === 'LOGIN' || x.actionType === 'PASSWORD_CHANGED') detail = '';
    return detail ? `${actionLabel(x.actionType)}: ${detail}` : actionLabel(x.actionType);
  };
  return { actionLabel, describe, actionTypes: Object.keys(ACTION_LABELS) };
}

// ───────────────────────────── Staff login ─────────────────────────────

export function StaffLogin() {
  const { staff, loading, loginStaff, demoStaffLogin, telegramStaffLogin } = useAuth();
  const tgTried = useRef(false);
  const { settings } = useShop();
  // Demo buttons: when the server allows public demo staff sign-in (DEMO_STAFF_LOGIN), or on the developer's own machine.
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const showDemo = settings?.demoStaffLogin || (isLocal && settings?.demoAuthEnabled);
  const navigate = useNavigate();
  const location = useLocation();
  // Page the staff member was going to (e.g. an order opened from a Telegram notification).
  const from = location.state?.from || new URLSearchParams(location.search).get('next');
  const [form, setForm] = useState({ login: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await loginStaff(form.login, form.password);
      navigate(staffTarget(user.role, from), { replace: true });
    } catch (err) {
      const status = err.response?.status;
      setError(
        err.code === 'NOT_STAFF'
          ? 'Bu mijoz hisobi. Bu yerga faqat admin va super admin kiradi. / Это аккаунт клиента.'
          : status === 401
            ? "Login yoki parol noto'g'ri. / Неверный логин или пароль."
            : status === 403
              ? "Hisob o'chirib qo'yilgan. Super adminga murojaat qiling. / Аккаунт отключён."
              : errorMessage(err, "Serverga ulanib bo'lmadi. / Нет связи с сервером.")
      );
      setBusy(false);
    }
  };

  const viaTelegram = async (silent = false) => {
    setBusy(true);
    setError('');
    try {
      const user = await telegramStaffLogin();
      navigate(staffTarget(user.role, from), { replace: true });
    } catch (err) {
      const status = err.response?.status;
      if (!silent || status !== 404) {
        setError(
          status === 404
            ? "Bu Telegram hisob xodim hisobiga ulanmagan. Kompyuterda panelga kirib: Sozlamalar → Telegramni ulash. / Telegram не привязан: Настройки → Привязать Telegram."
            : status === 403
              ? "Hisob o'chirib qo'yilgan. / Аккаунт отключён."
              : errorMessage(err, "Telegram orqali kirib bo'lmadi. / Вход через Telegram не удался.")
        );
      }
      setBusy(false);
    }
  };
  // Inside Telegram, try the linked account automatically once.
  useEffect(() => {
    // In demo mode the person picks a role, so skip it unless a specific page (e.g. an order from a bot message) was requested.
    if (isTelegram && settings && !loading && !staff && !tgTried.current && (from || !showDemo)) {
      tgTried.current = true;
      viaTelegram(true);
    }
  }, [loading, staff, settings]); // eslint-disable-line react-hooks/exhaustive-deps

  const demo = async (role) => {
    setBusy(true);
    setError('');
    try {
      const user = await demoStaffLogin(role);
      navigate(staffTarget(user.role, from), { replace: true });
    } catch (err) {
      setError(errorMessage(err, "Demo kirish ishlamadi. / Демо-вход не сработал."));
      setBusy(false);
    }
  };

  if (loading) return <PageLoader />;
  if (staff) return <Navigate to={staffTarget(staff.role, from)} replace />;

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-brand px-4 py-8 text-white">
      {/* soft gold glow */}
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-[#CBA054]/15 blur-3xl" />
      <div className="relative mx-auto w-full max-w-sm animate-pop-in">
        <div className="mb-6 text-center">
          <Logo size={56} withText={false} />
          <h1 className="mt-3 font-display text-2xl font-bold tracking-[0.14em]">GENTLEMAN</h1>
          <p className="mt-1 text-sm text-white/60">Xodimlar uchun kirish · Вход для сотрудников</p>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-2xl bg-surface p-5 text-ink shadow-pop sm:p-6">
          {error && <ErrorBox message={error} />}
          <Field label="Login · Логин">
            <input className="input" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} autoComplete="username" autoCapitalize="none" placeholder="admin1" required autoFocus={!isTelegram} />
          </Field>
          <Field label="Parol · Пароль">
            <div className="relative">
              <input className="input pr-11" type={show ? 'text' : 'password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" placeholder="••••••••" required />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label="Parolni ko'rsatish" className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-sub hover:text-ink">
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </Field>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            <Lock size={16} /> {busy ? 'Kirilmoqda…' : 'Kirish · Войти'}
          </button>
          {isTelegram && (
            <button type="button" disabled={busy} onClick={() => viaTelegram(false)} className="btn w-full bg-[#2AABEE] text-white hover:brightness-105">
              <Send size={16} /> Telegram orqali kirish
            </button>
          )}
        </form>

        {showDemo && (
          <section className="mt-6 animate-rise">
            <div className="mb-3 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[#CBA054]">
              <span className="h-px flex-1 bg-white/15" />
              <FlaskConical size={14} /> Demo kirish
              <span className="h-px flex-1 bg-white/15" />
            </div>
            <div className="grid gap-2.5">
              {[
                { role: 'ADMIN', icon: UserCog, title: 'Oddiy admin', sub: 'Buyurtmalar · mahsulotlar · ombor' },
                { role: 'SUPER_ADMIN', icon: ShieldCheck, title: 'Super admin', sub: 'Statistika · hisobotlar · adminlar' },
              ].map(({ role, icon: Icon, title, sub }) => (
                <button key={role} type="button" disabled={busy} onClick={() => demo(role)} className="group flex w-full items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#CBA054]/60 hover:bg-white/10 active:scale-[0.98] disabled:opacity-50">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#CBA054]/15 text-[#CBA054]">
                    <Icon size={21} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold">{title}</span>
                    <span className="block truncate text-xs text-white/55">{sub}</span>
                  </span>
                  <span className="text-lg text-white/40 transition group-hover:translate-x-0.5 group-hover:text-[#CBA054]">→</span>
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-center text-[11px] leading-relaxed text-white/45">Parolsiz kirish faqat demo uchun. Haqiqiy do'konda bu tugmalar bo'lmaydi.</p>
          </section>
        )}

        <Link to="/" className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 px-4 py-3 text-sm font-semibold text-white/80 transition hover:border-white/30 hover:bg-white/5 hover:text-white">
          <ArrowLeft size={16} /> Mijoz sahifasiga qaytish
        </Link>
        <p className="mt-3 text-center text-[11px] text-white/40">Do'kon, katalog va buyurtma berish · Магазин для покупателей</p>
      </div>
    </div>
  );
}

// ───────────────────────────── Personal settings (Admin and Super Admin) ─────────────────────────────

export function StaffSettings() {
  const { staff, applySession } = useAuth();
  const { tt, toast } = useUi();
  const savePreference = usePreference();
  const fileInput = useRef(null);
  const [name, setName] = useState(staff.fullName);
  const [phone, setPhone] = useState(staff.phone || '');
  const [busy, setBusy] = useState('');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const failed = (e) => toast(errorMessage(e, tt("Saqlab bo'lmadi", 'Не удалось сохранить')), 'error');

  useEffect(() => {
    setName(staff.fullName);
    setPhone(staff.phone || '');
  }, [staff.fullName, staff.phone]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy('profile');
    try {
      const { data } = await api.put('/auth/profile', { fullName: name, phone });
      applySession('staff', data);
      toast(tt("Ma'lumotlar saqlandi", 'Данные сохранены'));
    } catch (err) {
      failed(err);
    } finally {
      setBusy('');
    }
  };

  const uploadAvatar = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy('avatar');
    try {
      const body = new FormData();
      body.append('avatar', file);
      const { data } = await api.post('/auth/avatar', body);
      applySession('staff', data);
      toast(tt('Avatar yangilandi', 'Аватар обновлён'));
    } catch (err) {
      failed(err);
    } finally {
      setBusy('');
    }
  };
  const removeAvatar = async () => {
    try {
      const { data } = await api.delete('/auth/avatar');
      applySession('staff', data);
    } catch (err) {
      failed(err);
    }
  };

  const setPref = (patch, message) => savePreference(patch).then(() => toast(message)).catch(failed);

  const changePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (pw.newPassword !== pw.confirm) return setPwError(tt('Yangi parollar mos kelmadi.', 'Новые пароли не совпадают.'));
    if (pw.newPassword.length < 8 || !/[A-Za-z]/.test(pw.newPassword) || !/\d/.test(pw.newPassword)) {
      return setPwError(tt("Parol kamida 8 ta belgi bo'lib, harf va raqamdan iborat bo'lishi kerak.", 'Пароль: минимум 8 символов, буква и цифра.'));
    }
    setBusy('password');
    try {
      const { data } = await api.put('/auth/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      applySession('staff', data);
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast(tt("Parol o'zgartirildi", 'Пароль изменён'));
    } catch (err) {
      setPwError(err.response?.status === 400 ? tt("Joriy parol noto'g'ri yoki yangi parol talabga mos emas.", 'Текущий пароль неверен или новый не подходит.') : errorMessage(err));
    } finally {
      setBusy('');
    }
    return undefined;
  };

  const option = (active) => cx('flex min-h-[72px] flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-3 text-[13px] font-bold transition duration-200 active:scale-[.97]', active ? 'border-gold bg-gold-soft text-gold-dark' : 'border-line bg-surface text-ink/75 hover:border-ink/30');
  const theme = staff.theme || 'system';
  const lang = staff.lang === 'ru' ? 'ru' : 'uz';

  return (
    <>
      <PageHeader title={tt('Sozlamalar', 'Настройки')} subtitle={tt("Shaxsiy hisob, til va ko'rinish", 'Личный аккаунт, язык и оформление')} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tt('Profil', 'Профиль')}>
          <div className="mb-5 flex items-center gap-4">
            <div className="relative">
              <Avatar src={staff.avatar} name={staff.fullName} size={84} className="ring-2 ring-gold/40 ring-offset-2 ring-offset-surface" />
              <button type="button" onClick={() => fileInput.current.click()} disabled={busy === 'avatar'} aria-label={tt("Avatarni o'zgartirish", 'Изменить аватар')} className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full bg-primary text-on-primary shadow-card transition hover:scale-110 active:scale-95">
                <Camera size={16} />
              </button>
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={uploadAvatar} />
            </div>
            <div className="min-w-0 text-sm">
              <div className="truncate font-bold">{staff.fullName}</div>
              <div className="text-sub">{staff.role === 'SUPER_ADMIN' ? tt('Super admin', 'Супер-админ') : tt('Admin', 'Админ')} · {staff.login}</div>
              <div className="mt-1.5 flex gap-3 text-[13px] font-bold">
                <button type="button" className="text-gold-dark" onClick={() => fileInput.current.click()}>{busy === 'avatar' ? tt('Yuklanmoqda…', 'Загрузка…') : tt('Rasm yuklash', 'Загрузить фото')}</button>
                {staff.avatar && <button type="button" className="text-danger" onClick={removeAvatar}>{tt("O'chirish", 'Удалить')}</button>}
              </div>
              <div className="mt-1 text-[11px] text-sub">JPG, PNG, WEBP · 5 MB</div>
            </div>
          </div>
          <form onSubmit={saveProfile} className="space-y-4">
            <Field label={tt('Ism va familiya', 'Имя и фамилия')}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
            </Field>
            <Field label={tt('Telefon', 'Телефон')}>
              <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" maxLength={20} />
            </Field>
            <button type="submit" className="btn-primary" disabled={busy === 'profile'}>{tt('Saqlash', 'Сохранить')}</button>
          </form>
        </Panel>

        <div className="space-y-4">
          <Panel title={tt('Til', 'Язык')}>
            <div className="flex gap-3">
              {[['uz', "O'zbekcha"], ['ru', 'Русский']].map(([key, label]) => (
                <button key={key} type="button" className={option(lang === key)} onClick={() => lang !== key && setPref({ lang: key }, key === 'ru' ? 'Язык изменён' : "Til o'zgartirildi")}>
                  <span className="text-[11px] uppercase tracking-widest opacity-70">{key}</span>
                  <span className="flex items-center gap-1.5">{label}{lang === key && <Check size={15} />}</span>
                </button>
              ))}
            </div>
          </Panel>

          <Panel title={tt("Ko'rinish mavzusi", 'Тема оформления')}>
            <div className="flex gap-3">
              {THEMES.map(({ key, icon: Icon, uz, ru }) => (
                <button key={key} type="button" className={option(theme === key)} onClick={() => theme !== key && setPref({ theme: key }, tt("Mavzu o'zgartirildi", 'Тема изменена'))}>
                  <Icon size={20} />
                  {tt(uz, ru)}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-sub">{tt('«Tizim» — qurilmangiz sozlamasiga qarab avtomatik almashadi.', '«Системная» — меняется автоматически по настройкам устройства.')}</p>
          </Panel>
        </div>

        <TelegramLinkPanel />

        <Panel title={tt("Parolni o'zgartirish", 'Смена пароля')} className="lg:col-span-2">
          <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-3">
            {pwError && <div className="sm:col-span-3"><ErrorBox message={pwError} /></div>}
            <Field label={tt('Joriy parol', 'Текущий пароль')}>
              <input className="input" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
            </Field>
            <Field label={tt('Yangi parol', 'Новый пароль')} hint={tt('Kamida 8 ta belgi, harf va raqam', 'Минимум 8 символов, буква и цифра')}>
              <input className="input" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
            </Field>
            <Field label={tt('Yangi parolni takrorlang', 'Повторите новый пароль')}>
              <input className="input" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required />
            </Field>
            <div className="sm:col-span-3">
              <button type="submit" className="btn-primary" disabled={busy === 'password'}>{tt("Parolni o'zgartirish", 'Изменить пароль')}</button>
            </div>
          </form>
        </Panel>
      </div>
    </>
  );
}

/** Links the staff profile to a Telegram account: one-time deep link, then the bot confirms. */
function TelegramLinkPanel() {
  const { staff, applySession } = useAuth();
  const { tt, toast } = useUi();
  const [waiting, setWaiting] = useState(false);
  const [busy, setBusy] = useState(false);
  const poll = useRef(null);
  useEffect(() => () => clearInterval(poll.current), []);
  useEffect(() => {
    if (staff.staffTelegramLinked && waiting) {
      setWaiting(false);
      clearInterval(poll.current);
      toast(tt('Telegram ulandi', 'Telegram привязан'));
    }
  }, [staff.staffTelegramLinked, waiting]); // eslint-disable-line react-hooks/exhaustive-deps

  const link = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/auth/telegram-link');
      if (isTelegram && tg?.openTelegramLink) tg.openTelegramLink(data.link);
      else window.open(data.link, '_blank', 'noopener');
      setWaiting(true);
      // Watch for the bot's confirmation for up to 10 minutes.
      clearInterval(poll.current);
      const started = Date.now();
      poll.current = setInterval(async () => {
        if (Date.now() - started > 10 * 60 * 1000) {
          clearInterval(poll.current);
          setWaiting(false);
          return;
        }
        try {
          const me = await api.get('/auth/me');
          if (me.data.user.staffTelegramLinked) applySession('staff', me.data);
        } catch (_) {
          /* keep waiting */
        }
      }, 3000);
    } catch (e) {
      toast(e.response?.status === 503 ? tt('Telegram bot ishlamayapti.', 'Telegram-бот не запущен.') : errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const unlink = async () => {
    try {
      const { data } = await api.delete('/auth/telegram-link');
      applySession('staff', data);
      toast(tt('Telegram uzildi', 'Telegram отвязан'));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Panel title="Telegram" className="lg:col-span-2">
      {staff.staffTelegramLinked ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[#2AABEE] text-white"><Send size={19} /></span>
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-bold">{tt('Ulangan', 'Привязан')}{staff.staffTelegramUsername ? ` · @${staff.staffTelegramUsername}` : ''}</div>
            <div className="text-sub">{staff.role === 'ADMIN' ? tt("Botda: /admin — panelni ochish, /add — mahsulot qo'shish.", 'В боте: /admin — панель, /add — добавить товар.') : tt('Botda /admin — panelni Telegram ichida ochish.', 'В боте /admin — открыть панель в Telegram.')}</div>
          </div>
          <button type="button" className="btn-outline btn-sm" onClick={unlink}><Unlink size={15} /> {tt('Uzish', 'Отвязать')}</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 text-sm text-sub">
            {waiting
              ? tt("Telegram'da botni oching va «Start» ni bosing. Ulanish shu sahifada avtomatik ko'rinadi…", 'Откройте бота в Telegram и нажмите «Start». Привязка появится здесь автоматически…')
              : tt("Telegram hisobingizni ulang: panelga Telegram orqali parolsiz kirasiz va buyurtmalar haqida xabar olasiz." + (staff.role === 'ADMIN' ? " Mahsulotlarni ham botdan qo'shasiz." : ''), 'Привяжите Telegram: вход в панель без пароля и уведомления о заказах.' + (staff.role === 'ADMIN' ? ' Товары тоже можно добавлять через бота.' : ''))}
          </div>
          <button type="button" className="btn bg-[#2AABEE] text-white hover:brightness-105" onClick={link} disabled={busy}>
            <Link2 size={16} /> {waiting ? tt('Havolani qayta ochish', 'Открыть ссылку снова') : tt('Telegramni ulash', 'Привязать Telegram')}
          </button>
        </div>
      )}
    </Panel>
  );
}

// ───────────────────────────── Products ─────────────────────────────

export function ProductsPage({ readOnly = false }) {
  const { tt, toast } = useUi();
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({ category: '', status: '', stock: '', sort: 'newest' });
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState(null);
  const query = useDebounced(q);
  const { data, loading, error, reload } = useFetch('/admin/products', { q: query, ...filters, page, limit: 15 });
  const categories = useFetch('/admin/categories');
  const failed = (e) => toast(errorMessage(e, tt('Amalni bajarib boʻlmadi', 'Не удалось выполнить')), 'error');

  const setFilter = (key) => (value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const patch = async (product, body, message) => {
    try {
      await api.put(`/products/${product._id}`, body);
      toast(message);
      reload();
    } catch (e) {
      failed(e);
    }
  };
  const remove = async () => {
    try {
      await api.delete(`/products/${toDelete._id}`);
      toast(tt("Mahsulot o'chirildi", 'Товар удалён'));
      setToDelete(null);
      reload();
    } catch (e) {
      failed(e);
    }
  };

  return (
    <>
      <PageHeader title={tt('Mahsulotlar', 'Товары')} subtitle={data ? tt(`${data.total} ta mahsulot`, `Товаров: ${data.total}`) : ''}>
        {!readOnly && (
          <Link to="/admin/products/new" className="btn-primary">
            <Plus size={17} /> {tt("Mahsulot qo'shish", 'Добавить товар')}
          </Link>
        )}
      </PageHeader>
      {readOnly && <ReadOnlyNote text={tt("Faqat ko'rish rejimi. Mahsulotlarni faqat admin yaratadi, tahrirlaydi va o'chiradi.", 'Только просмотр. Создавать, изменять и удалять товары может только админ.')} />}

      <div className="mb-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tt("Nomi bo'yicha qidirish…", 'Поиск по названию…')} />
        <Select value={filters.category} onChange={setFilter('category')} label={tt('Kategoriya', 'Категория')}>
          <option value="">{tt('Barcha kategoriyalar', 'Все категории')}</option>
          {categories.data?.categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </Select>
        <Select value={filters.status} onChange={setFilter('status')} label={tt('Holat', 'Статус')}>
          <option value="">{tt('Har qanday holat', 'Любой статус')}</option>
          <option value="active">{tt('Faol', 'Активные')}</option>
          <option value="inactive">{tt('Nofaol', 'Неактивные')}</option>
        </Select>
        <Select value={filters.stock} onChange={setFilter('stock')} label={tt('Qoldiq', 'Остаток')}>
          <option value="">{tt('Har qanday qoldiq', 'Любой остаток')}</option>
          <option value="low">{tt('Kam qolgan', 'Мало на складе')}</option>
          <option value="out">{tt('Tugagan', 'Нет в наличии')}</option>
        </Select>
        <Select value={filters.sort} onChange={setFilter('sort')} label={tt('Saralash', 'Сортировка')}>
          <option value="newest">{tt('Avval yangilari', 'Сначала новые')}</option>
          <option value="popular">{tt("Ko'p sotilganlar", 'Самые продаваемые')}</option>
          <option value="price_asc">{tt('Narx ↑', 'Цена ↑')}</option>
          <option value="price_desc">{tt('Narx ↓', 'Цена ↓')}</option>
          <option value="stock_asc">{tt('Qoldiq ↑', 'Остаток ↑')}</option>
          <option value="name">{tt("Nomi bo'yicha", 'По названию')}</option>
        </Select>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />}
      <Panel className="!p-0">
        {loading && !data ? (
          <PageLoader />
        ) : (
          <>
          <ul className="divide-y divide-line md:hidden">
            {data?.items.map((p) => (
              <li key={p._id} className="px-4 py-3">
                <div className="flex gap-3">
                  <img src={imageUrl(p.images[0])} alt="" className="h-[68px] w-[52px] shrink-0 rounded-lg bg-photo object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-1.5">
                      <span className="line-clamp-2 flex-1 text-[14px] font-semibold leading-snug">{p.name}</span>
                      {p.isFeatured && <Star size={13} className="mt-0.5 shrink-0 fill-gold text-gold" />}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-sub">{p.category?.name} · {tt(`${p.soldCount} sotilgan`, `продано ${p.soldCount}`)}{p.reviewCount ? ` · ★ ${p.rating.toFixed(1)}` : ''}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="whitespace-nowrap text-[14px] font-bold">{formatPrice(p.price)}</span>
                      {p.discountPercent > 0 && <span className="whitespace-nowrap text-xs text-sub line-through">{formatPrice(p.oldPrice)}</span>}
                      {p.totalStock === 0 ? <Badge tone="red">{tt('Tugagan', 'Нет')}</Badge> : p.totalStock <= data.lowStockThreshold ? <Badge tone="amber">{p.totalStock} · {tt('kam', 'мало')}</Badge> : <Badge>{p.totalStock} {tt('dona', 'шт.')}</Badge>}
                      {!p.isActive && <Badge>{tt('Nofaol', 'Скрыт')}</Badge>}
                    </div>
                  </div>
                </div>
                {!readOnly && (
                  <div className="mt-2 flex justify-end gap-1 border-t border-line/60 pt-2">
                    <button type="button" aria-label={tt('Tavsiya etilgan', 'Рекомендуемый')} onClick={() => patch(p, { isFeatured: !p.isFeatured }, p.isFeatured ? tt('Tavsiyalardan olindi', 'Убран из рекомендаций') : tt("Tavsiyalarga qo'shildi", 'Добавлен в рекомендации'))} className="icon-btn !h-9 !w-9"><Star size={16} className={p.isFeatured ? 'fill-gold text-gold' : 'text-sub'} /></button>
                    <button type="button" aria-label={p.isActive ? tt('Yashirish', 'Скрыть') : tt("Ko'rsatish", 'Показать')} onClick={() => patch(p, { isActive: !p.isActive }, p.isActive ? tt('Mahsulot yashirildi', 'Товар скрыт') : tt('Mahsulot faollashtirildi', 'Товар активирован'))} className="icon-btn !h-9 !w-9">{p.isActive ? <EyeOff size={16} className="text-sub" /> : <Eye size={16} className="text-ok" />}</button>
                    <Link to={`/admin/products/${p._id}/edit`} className="btn-outline btn-sm"><Pencil size={14} /> {tt('Tahrirlash', 'Изменить')}</Link>
                    <button type="button" aria-label={tt("O'chirish", 'Удалить')} onClick={() => setToDelete(p)} className="icon-btn !h-9 !w-9 !text-danger hover:!bg-danger-soft"><Trash2 size={16} /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="table-base min-w-[780px]">
              <thead>
                <tr>
                  <th>{tt('Mahsulot', 'Товар')}</th><th>{tt('Kategoriya', 'Категория')}</th><th>{tt('Narx', 'Цена')}</th><th>{tt('Qoldiq', 'Остаток')}</th><th>{tt('Sotilgan', 'Продано')}</th><th>{tt('Reyting', 'Рейтинг')}</th><th>{tt('Holat', 'Статус')}</th>{!readOnly && <th className="text-right">{tt('Amallar', 'Действия')}</th>}
                </tr>
              </thead>
              <tbody>
                {data?.items.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <img src={imageUrl(p.images[0])} alt="" className="h-12 w-9 shrink-0 rounded-md bg-photo object-cover" />
                        <div className="min-w-0">
                          <div className="max-w-[250px] truncate font-semibold">{p.name}</div>
                          <div className="text-xs text-sub">{tt(`${p.sizes.length} o'lcham · ${p.colors.length} rang`, `Размеров: ${p.sizes.length} · цветов: ${p.colors.length}`)} {p.isFeatured && <Star size={11} className="ml-1 inline fill-gold text-gold" />}</div>
                        </div>
                      </div>
                    </td>
                    <td>{p.category?.name}</td>
                    <td className="whitespace-nowrap font-semibold">
                      {formatPrice(p.price)}
                      {p.discountPercent > 0 && <div className="text-xs font-normal text-sub line-through">{formatPrice(p.oldPrice)}</div>}
                    </td>
                    <td>
                      {p.totalStock === 0 ? <Badge tone="red">{tt('Tugagan', 'Нет')}</Badge> : p.totalStock <= data.lowStockThreshold ? <Badge tone="amber">{p.totalStock} · {tt('kam', 'мало')}</Badge> : p.totalStock}
                    </td>
                    <td>{p.soldCount}</td>
                    <td className="whitespace-nowrap">{p.reviewCount ? <span className="inline-flex items-center gap-1"><Star size={13} className="fill-gold text-gold" />{p.rating.toFixed(1)} <span className="text-sub">({p.reviewCount})</span></span> : '—'}</td>
                    <td>{p.isActive ? <Badge tone="green">{tt('Faol', 'Активен')}</Badge> : <Badge>{tt('Nofaol', 'Скрыт')}</Badge>}</td>
                    {!readOnly && (
                      <td>
                        <div className="flex justify-end gap-0.5">
                          <button type="button" title={tt('Tavsiya etilgan', 'Рекомендуемый')} onClick={() => patch(p, { isFeatured: !p.isFeatured }, p.isFeatured ? tt('Tavsiyalardan olindi', 'Убран из рекомендаций') : tt("Tavsiyalarga qo'shildi", 'Добавлен в рекомендации'))} className="icon-btn !h-9 !w-9">
                            <Star size={16} className={p.isFeatured ? 'fill-gold text-gold' : 'text-sub'} />
                          </button>
                          <button type="button" title={p.isActive ? tt('Yashirish', 'Скрыть') : tt("Ko'rsatish", 'Показать')} onClick={() => patch(p, { isActive: !p.isActive }, p.isActive ? tt('Mahsulot yashirildi', 'Товар скрыт') : tt('Mahsulot faollashtirildi', 'Товар активирован'))} className="icon-btn !h-9 !w-9">
                            {p.isActive ? <EyeOff size={16} className="text-sub" /> : <Eye size={16} className="text-ok" />}
                          </button>
                          <Link to={`/admin/products/${p._id}/edit`} title={tt('Tahrirlash', 'Изменить')} className="icon-btn !h-9 !w-9"><Pencil size={16} /></Link>
                          <button type="button" title={tt("O'chirish", 'Удалить')} onClick={() => setToDelete(p)} className="icon-btn !h-9 !w-9 !text-danger hover:!bg-danger-soft"><Trash2 size={16} /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.items.length === 0 && <EmptyState title={tt('Mahsulot topilmadi', 'Товары не найдены')} text={tt("Qidiruv yoki filtrlarni o'zgartirib ko'ring.", 'Измените поиск или фильтры.')} />}
          </>
        )}
      </Panel>
      <Pagination page={page} pages={data?.pages} onChange={setPage} />

      <Modal open={Boolean(toDelete)} onClose={() => setToDelete(null)} title={tt("Mahsulot o'chirilsinmi?", 'Удалить товар?')} footer={<><button type="button" className="btn-outline" onClick={() => setToDelete(null)}>{tt('Bekor qilish', 'Отмена')}</button><button type="button" className="btn-danger" onClick={remove}>{tt("O'chirish", 'Удалить')}</button></>}>
        <p className="text-sm">{tt(`«${toDelete?.name}» do'kondan o'chiriladi. Mavjud buyurtmalarda mahsulot ma'lumoti saqlanib qoladi, shuning uchun buyurtmalar tarixi va analitika o'zgarmaydi.`, `«${toDelete?.name}» будет удалён из магазина. В существующих заказах данные товара сохранятся, история и аналитика не изменятся.`)}</p>
      </Modal>
    </>
  );
}

// ───────────────────────────── Orders ─────────────────────────────

export function OrdersPage() {
  const base = useBase();
  const { tt, statusLabel } = useUi();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const query = useDebounced(q);
  const { data, loading, error, reload } = useFetch('/admin/orders', { q: query, status, page, limit: 15 });
  const tabs = ['', ...ORDER_STATUSES];

  return (
    <>
      <PageHeader title={tt('Buyurtmalar', 'Заказы')} subtitle={data ? tt(`${data.statusCounts.ALL} ta buyurtma`, `Заказов: ${data.statusCounts.ALL}`) : ''} />
      {base === '/super' && <ReadOnlyNote text={tt("Faqat ko'rish rejimi. Buyurtma holatini adminlar o'zgartiradi.", 'Только просмотр. Статусы заказов меняют админы.')} />}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {tabs.map((s) => (
          <button key={s || 'ALL'} type="button" onClick={() => { setStatus(s); setPage(1); }} className={cx('chip', status === s && 'chip-active')}>
            {s ? statusLabel(s) : tt('Barchasi', 'Все')} <span className="opacity-60">{data?.statusCounts[s || 'ALL'] ?? ''}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tt('Buyurtma raqami, mijoz yoki telefon…', 'Номер заказа, клиент или телефон…')} />
      </div>
      {error && <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />}
      <Panel className="!p-0">
        {loading && !data ? <PageLoader /> : (
          <>
          {data && <OrderCards orders={data.items} base={base} statusLabel={statusLabel} tt={tt} />}
          <div className="hidden overflow-x-auto md:block">
            <table className="table-base min-w-[720px]">
              <thead><tr><th>{tt('Buyurtma', 'Заказ')}</th><th>{tt('Sana', 'Дата')}</th><th>{tt('Mijoz', 'Клиент')}</th><th>{tt('Soni', 'Кол-во')}</th><th>{tt('Summa', 'Сумма')}</th><th>{tt('Holat', 'Статус')}</th><th /></tr></thead>
              <tbody>
                {data?.items.map((o) => (
                  <tr key={o._id}>
                    <td className="font-bold">{o.orderNumber}</td>
                    <td className="whitespace-nowrap text-sub">{formatDateTime(o.createdAt)}</td>
                    <td><div className="font-medium">{o.customerInfo.name}</div><div className="text-xs text-sub">{o.customerInfo.phone}</div></td>
                    <td>{o.items.reduce((s, i) => s + i.quantity, 0)}</td>
                    <td className="whitespace-nowrap font-semibold">{formatPrice(o.total)}</td>
                    <td><StatusBadge status={o.status} label={statusLabel(o.status)} /></td>
                    <td className="text-right"><Link to={`${base}/orders/${o._id}`} className="btn-outline btn-sm">{tt('Ochish', 'Открыть')}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.items.length === 0 && <EmptyState title={tt('Buyurtma topilmadi', 'Заказы не найдены')} />}
          </>
        )}
      </Panel>
      <Pagination page={page} pages={data?.pages} onChange={setPage} />
    </>
  );
}

export function OrderDetailPage({ readOnly = false }) {
  const { id } = useParams();
  const base = useBase();
  const { tt, toast, statusLabel } = useUi();
  const { data, loading, error, reload } = useFetch(`/admin/orders/${id}`);
  const [override, setOverride] = useState(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const order = override && override._id === id ? override : data?.order;

  const actions = {
    CONFIRMED: tt('Buyurtmani tasdiqlash', 'Подтвердить заказ'),
    PROCESSING: tt('Tayyorlashga olish', 'Взять в обработку'),
    SHIPPED: tt("Jo'natildi deb belgilash", 'Отметить отправленным'),
    COMPLETED: tt('Yakunlash', 'Завершить'),
  };

  const change = async (status, cancelReason) => {
    setBusy(true);
    try {
      const res = await api.patch(`/admin/orders/${id}/status`, { status, reason: cancelReason });
      setOverride(res.data.order);
      setCancelOpen(false);
      setReason('');
      toast(status === 'CANCELLED' ? tt('Buyurtma bekor qilindi, mahsulotlar omborga qaytarildi', 'Заказ отменён, товары возвращены на склад') : `${tt('Yangi holat', 'Новый статус')}: ${statusLabel(status)}`);
    } catch (e) {
      toast(errorMessage(e, tt("Holatni o'zgartirib bo'lmadi", 'Не удалось изменить статус')), 'error');
      reload();
    } finally {
      setBusy(false);
    }
  };

  if (loading && !order) return <PageLoader />;
  if (error && !order) return <ErrorBox message={error} onRetry={reload} />;
  const next = nextStatuses(order.status);
  const open = !['COMPLETED', 'CANCELLED'].includes(order.status);
  const info = (label, value) => <div><dt className="text-xs text-sub">{label}</dt><dd className="font-medium">{value}</dd></div>;

  return (
    <>
      <Link to={`${base}/orders`} className="mb-3 inline-flex items-center gap-1 text-[13px] font-bold text-gold-dark"><ArrowLeft size={15} /> {tt('Buyurtmalar', 'Заказы')}</Link>
      <PageHeader title={`${tt('Buyurtma', 'Заказ')} ${order.orderNumber}`} subtitle={formatDateTime(order.createdAt)}>
        <StatusBadge status={order.status} label={statusLabel(order.status)} />
      </PageHeader>
      {readOnly && <ReadOnlyNote text={tt("Faqat ko'rish rejimi. Buyurtma holatini adminlar o'zgartiradi.", 'Только просмотр. Статусы заказов меняют админы.')} />}

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {!readOnly && open && (
            <Panel title={tt("Holatni o'zgartirish", 'Изменить статус')}>
              <div className="grid gap-2 sm:flex sm:flex-wrap">
                {next.map((s, i) => (
                  <button key={s} type="button" disabled={busy} onClick={() => change(s)} className={cx(i === 0 ? 'btn-primary' : 'btn-outline', 'w-full sm:w-auto')}>{actions[s]}</button>
                ))}
                <button type="button" disabled={busy} onClick={() => setCancelOpen(true)} className="btn w-full border border-danger/30 text-danger hover:bg-danger-soft sm:w-auto">{tt('Bekor qilish', 'Отменить заказ')}</button>
              </div>
            </Panel>
          )}
          {order.status === 'CANCELLED' && <ErrorBox message={`${tt('Bekor qilingan', 'Отменён')}: ${order.cancelReason || '—'}. ${tt('Mahsulotlar omborga qaytarilgan.', 'Товары возвращены на склад.')}`} />}

          <Panel title={`${tt('Mahsulotlar', 'Товары')} (${order.items.reduce((s, i) => s + i.quantity, 0)})`}>
            <ul className="-mx-4 divide-y divide-line border-y border-line sm:-mx-5 md:hidden">
              {order.items.map((i) => (
                <li key={`m${i.product}${i.size}${i.color}`} className="flex gap-3 px-4 py-3 sm:px-5">
                  <img src={imageUrl(i.image)} alt="" className="h-16 w-12 shrink-0 rounded-lg bg-photo object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[14px] font-semibold leading-snug">{i.name}</div>
                    <div className="mt-0.5 text-xs text-sub">{i.size} · {i.color}</div>
                    <div className="mt-1 flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="text-sub">{i.quantity} × {formatPrice(i.price)}</span>
                      <span className="whitespace-nowrap font-bold">{formatPrice(i.lineTotal)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="table-base min-w-[520px]">
                <thead><tr><th>{tt('Mahsulot', 'Товар')}</th><th>{tt("O'lcham / rang", 'Размер / цвет')}</th><th>{tt('Narx', 'Цена')}</th><th>{tt('Soni', 'Кол-во')}</th><th className="text-right">{tt('Jami', 'Итого')}</th></tr></thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={`${i.product}${i.size}${i.color}`}>
                      <td><div className="flex items-center gap-3"><img src={imageUrl(i.image)} alt="" className="h-12 w-9 rounded-md bg-photo object-cover" /><span className="font-semibold">{i.name}</span></div></td>
                      <td>{i.size} / {i.color}</td>
                      <td className="whitespace-nowrap">{formatPrice(i.price)}</td>
                      <td>{i.quantity}</td>
                      <td className="whitespace-nowrap text-right font-semibold">{formatPrice(i.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 space-y-1 text-right text-sm">
              <div className="text-sub">{tt('Chegirmasiz', 'Без скидки')}: {formatPrice(order.subtotal)}</div>
              {order.discount > 0 && <div className="text-sub">{tt('Chegirma', 'Скидка')}: −{formatPrice(order.discount)}</div>}
              <div className="text-xl font-extrabold">{tt('Jami', 'Итого')}: {formatPrice(order.total)}</div>
              <div className="text-xs text-sub">{tt("To'lov: demo, buyurtmani olganda — haqiqiy to'lov yo'q", 'Оплата: демо, при получении — реальной оплаты нет')}</div>
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title={tt('Mijoz va yetkazib berish', 'Клиент и доставка')}>
            <dl className="space-y-2 text-sm">
              {info(tt('Ism', 'Имя'), order.customerInfo.name)}
              {info(tt('Telefon', 'Телефон'), <a href={`tel:${order.customerInfo.phone}`} className="font-semibold text-gold-dark underline-offset-2 hover:underline">{order.customerInfo.phone}</a>)}
              {info(tt('Manzil', 'Адрес'), order.customerInfo.address)}
              {order.customerInfo.notes && info(tt('Izoh', 'Комментарий'), order.customerInfo.notes)}
            </dl>
            {order.customer && <Link to={`${base}/customers/${order.customer._id}`} className="mt-3 inline-block text-[13px] font-bold text-gold-dark">{tt('Mijoz sahifasi', 'Профиль клиента')} →</Link>}
          </Panel>
          <Panel title={tt('Xaritadagi manzil', 'Точка на карте')}>
            {order.customerInfo.location?.lat != null ? (
              <MapView point={order.customerInfo.location} labels={{ google: 'Google Maps', yandex: tt('Yandex Xaritalar', 'Яндекс Карты') }} />
            ) : (
              <p className="text-sm text-sub">{tt('Mijoz xaritada nuqta belgilamagan.', 'Клиент не отметил точку на карте.')}</p>
            )}
          </Panel>
          <Panel title={tt('Holatlar tarixi', 'История статусов')}>
            <ol className="space-y-3 border-l-2 border-line pl-4">
              {order.statusHistory.map((h) => (
                <li key={h.status + h.at} className="relative text-[13px]">
                  <span className="absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full bg-gold ring-4 ring-surface" />
                  <StatusBadge status={h.status} label={statusLabel(h.status)} />
                  <div className="mt-1 text-sub">{formatDateTime(h.at)}{h.by ? ` · ${h.by.fullName}` : ''}</div>
                  {h.status === 'CANCELLED' && h.note && <div className="text-sub">{h.note}</div>}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title={tt('Buyurtmani bekor qilish', 'Отмена заказа')} footer={<><button type="button" className="btn-outline" onClick={() => setCancelOpen(false)}>{tt('Orqaga', 'Назад')}</button><button type="button" className="btn-danger" disabled={busy || reason.trim().length < 3} onClick={() => change('CANCELLED', reason)}>{tt('Bekor qilish', 'Отменить заказ')}</button></>}>
        <Field label={tt('Sabab (majburiy)', 'Причина (обязательно)')} hint={tt('Band qilingan mahsulotlar omborga avtomatik qaytariladi.', 'Зарезервированные товары автоматически вернутся на склад.')}>
          <textarea className="input min-h-[90px]" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} autoFocus />
        </Field>
      </Modal>
    </>
  );
}

// ───────────────────────────── Customers ─────────────────────────────

export function CustomersPage() {
  const base = useBase();
  const { tt } = useUi();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const query = useDebounced(q);
  const { data, loading, error, reload } = useFetch('/admin/customers', { q: query, page, limit: 15 });

  return (
    <>
      <PageHeader title={tt('Mijozlar', 'Клиенты')} subtitle={data ? tt(`${data.total} ta mijoz`, `Клиентов: ${data.total}`) : ''} />
      <div className="mb-4 flex"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tt('Ism, telefon yoki login…', 'Имя, телефон или логин…')} /></div>
      {error && <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />}
      <Panel className="!p-0">
        {loading && !data ? <PageLoader /> : (
          <>
          <ul className="divide-y divide-line md:hidden">
            {data?.items.map((c) => (
              <li key={c._id}>
                <Link to={`${base}/customers/${c._id}`} className="flex items-center gap-3 px-4 py-3 transition active:bg-muted">
                  <Avatar name={c.fullName} size={38} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{c.fullName}</div>
                    <div className="truncate text-xs text-sub">{c.phone || (c.telegramUsername ? `@${c.telegramUsername}` : c.login || 'Telegram')}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="whitespace-nowrap text-[14px] font-bold">{formatPrice(c.totalSpent)}</div>
                    <div className="text-xs text-sub">{tt(`${c.ordersCount} ta buyurtma`, `заказов: ${c.ordersCount}`)}</div>
                  </div>
                  <ChevronRight size={17} className="shrink-0 text-sub" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="table-base min-w-[720px]">
              <thead><tr><th>{tt('Mijoz', 'Клиент')}</th><th>{tt('Telefon', 'Телефон')}</th><th>{tt("Ro'yxatdan o'tgan", 'Регистрация')}</th><th>{tt('Buyurtmalar', 'Заказы')}</th><th>{tt('Jami xarid', 'Сумма покупок')}</th><th>{tt('Oxirgi buyurtma', 'Последний заказ')}</th><th /></tr></thead>
              <tbody>
                {data?.items.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={c.fullName} size={32} />
                        <div><div className="font-semibold">{c.fullName}</div><div className="text-xs text-sub">{c.telegramUsername ? `@${c.telegramUsername}` : c.login || 'Telegram'}</div></div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">{c.phone || '—'}</td>
                    <td className="text-sub">{formatDate(c.createdAt)}</td>
                    <td>{c.ordersCount}</td>
                    <td className="whitespace-nowrap font-semibold">{formatPrice(c.totalSpent)}</td>
                    <td className="text-sub">{formatDate(c.lastOrderAt)}</td>
                    <td className="text-right"><Link to={`${base}/customers/${c._id}`} className="btn-outline btn-sm">{tt('Ochish', 'Открыть')}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.items.length === 0 && <EmptyState title={tt('Mijoz topilmadi', 'Клиенты не найдены')} />}
          </>
        )}
      </Panel>
      <Pagination page={page} pages={data?.pages} onChange={setPage} />
    </>
  );
}

export function CustomerDetailPage() {
  const { id } = useParams();
  const base = useBase();
  const { tt, statusLabel } = useUi();
  const { data, loading, error, reload } = useFetch(`/admin/customers/${id}`);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const { customer, orders, stats } = data;
  const info = (label, value) => <div><dt className="text-xs text-sub">{label}</dt><dd className="font-medium">{value}</dd></div>;
  return (
    <>
      <Link to={`${base}/customers`} className="mb-3 inline-flex items-center gap-1 text-[13px] font-bold text-gold-dark"><ArrowLeft size={15} /> {tt('Mijozlar', 'Клиенты')}</Link>
      <PageHeader title={customer.fullName} subtitle={`${tt("Ro'yxatdan o'tgan", 'Клиент с')}: ${formatDate(customer.createdAt)}`} />
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Panel title={tt("Ma'lumotlar", 'Данные')}>
          <dl className="space-y-2 text-sm">
            {info(tt('Telefon', 'Телефон'), customer.phone ? <a href={`tel:${customer.phone}`} className="font-semibold text-gold-dark">{customer.phone}</a> : '—')}
            {info(tt('Manzil', 'Адрес'), customer.address || '—')}
            {info('Login', customer.login || '—')}
            {info('Telegram', customer.telegramId ? `${customer.telegramUsername ? `@${customer.telegramUsername}` : customer.telegramId} (${customer.telegramVerified ? tt('tasdiqlangan', 'подтверждён') : tt('tekshirilmagan, demo', 'не проверен, демо')})` : '—')}
            {info(tt('Oxirgi kirish', 'Последний вход'), formatDateTime(customer.lastLoginAt))}
          </dl>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
            <div><div className="text-lg font-extrabold">{stats.ordersCount}</div><div className="text-[11px] text-sub">{tt('buyurtma', 'заказов')}</div></div>
            <div><div className="text-lg font-extrabold">{stats.cancelledCount}</div><div className="text-[11px] text-sub">{tt('bekor', 'отмен')}</div></div>
            <div><div className="text-[13px] font-extrabold leading-7">{formatPrice(stats.totalSpent)}</div><div className="text-[11px] text-sub">{tt('xarid', 'покупки')}</div></div>
          </div>
        </Panel>
        <Panel title={tt('Buyurtmalar tarixi', 'История заказов')}>
          <OrderCards orders={orders} base={base} statusLabel={statusLabel} tt={tt} showCustomer={false} inset />
          <div className="-mx-4 hidden overflow-x-auto sm:-mx-5 md:block">
            <table className="table-base min-w-[520px]">
              <thead><tr><th className="!pl-5">{tt('Buyurtma', 'Заказ')}</th><th>{tt('Sana', 'Дата')}</th><th>{tt('Mahsulotlar', 'Товары')}</th><th>{tt('Summa', 'Сумма')}</th><th>{tt('Holat', 'Статус')}</th><th /></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td className="!pl-5 font-bold">{o.orderNumber}</td>
                    <td className="whitespace-nowrap text-sub">{formatDateTime(o.createdAt)}</td>
                    <td className="max-w-[220px] truncate">{o.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</td>
                    <td className="whitespace-nowrap font-semibold">{formatPrice(o.total)}</td>
                    <td><StatusBadge status={o.status} label={statusLabel(o.status)} /></td>
                    <td className="!pr-5 text-right"><Link to={`${base}/orders/${o._id}`} className="btn-outline btn-sm">{tt('Ochish', 'Открыть')}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {orders.length === 0 && <EmptyState title={tt("Bu mijozda hali buyurtma yo'q", 'У клиента пока нет заказов')} />}
        </Panel>
      </div>
    </>
  );
}
