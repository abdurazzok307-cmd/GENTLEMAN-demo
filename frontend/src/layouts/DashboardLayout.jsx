import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BarChart3, Boxes, FileBarChart, FolderTree, KeyRound, LayoutDashboard, LogOut, Menu, Monitor, Moon, Package, PlusCircle, ServerCog, Settings,
  ShoppingBag, Store, Sun, UserCog, Users, X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import { Avatar, Badge, Logo, PageLoader, Reveal } from '../components/ui';
import { applyTheme } from '../telegram/telegram';
import { cx } from '../utils/format';

export const ROLE_HOME = { ADMIN: '/admin', SUPER_ADMIN: '/super' };

/**
 * Where a staff member should land after sign-in: the requested dashboard page
 * (e.g. an order opened from a Telegram notification) or their home page.
 * Order / customer pages exist in both dashboards, so the prefix is swapped when needed.
 */
export function staffTarget(role, from) {
  const home = ROLE_HOME[role] || '/';
  if (typeof from !== 'string' || !from.startsWith('/')) return home;
  if (from === home || from.startsWith(`${home}/`)) return from;
  const shared = /^\/(admin|super)(\/(orders|customers)(\/[^/?#]+)?)$/.exec(from);
  return shared ? `${home}${shared[2]}` : home;
}

const menus = (tt) => ({
  ADMIN: [
    { to: '/admin', label: tt('Boshqaruv paneli', 'Панель управления'), icon: LayoutDashboard, end: true },
    { to: '/admin/products', label: tt('Mahsulotlar', 'Товары'), icon: Package, end: true },
    { to: '/admin/products/new', label: tt("Mahsulot qo'shish", 'Добавить товар'), icon: PlusCircle },
    { to: '/admin/categories', label: tt('Kategoriyalar', 'Категории'), icon: FolderTree },
    { to: '/admin/orders', label: tt('Buyurtmalar', 'Заказы'), icon: ShoppingBag },
    { to: '/admin/customers', label: tt('Mijozlar', 'Клиенты'), icon: Users },
    { to: '/admin/inventory', label: tt('Ombor', 'Склад'), icon: Boxes },
    { to: '/admin/store', label: tt("Do'kon ma'lumotlari", 'Данные магазина'), icon: Store },
    { to: '/admin/settings', label: tt('Sozlamalar', 'Настройки'), icon: Settings },
  ],
  SUPER_ADMIN: [
    { to: '/super', label: tt("Umumiy ko'rinish", 'Обзор'), icon: LayoutDashboard, end: true },
    { to: '/super/analytics', label: tt('Analitika', 'Аналитика'), icon: BarChart3 },
    { to: '/super/reports', label: tt('Savdo hisobotlari', 'Отчёты о продажах'), icon: FileBarChart },
    { to: '/super/products', label: tt('Mahsulotlar', 'Товары'), icon: Package, tag: tt("Faqat ko'rish", 'Просмотр') },
    { to: '/super/orders', label: tt('Buyurtmalar', 'Заказы'), icon: ShoppingBag },
    { to: '/super/customers', label: tt('Mijozlar', 'Клиенты'), icon: Users },
    { to: '/super/admins', label: tt('Adminlar', 'Администраторы'), icon: UserCog },
    { to: '/super/activity', label: tt('Adminlar faoliyati', 'Журнал действий'), icon: Activity },
    { to: '/super/system', label: tt('Tizim holati', 'Состояние системы'), icon: ServerCog },
    { to: '/super/settings', label: tt('Sozlamalar', 'Настройки'), icon: Settings },
  ],
});

export const THEMES = [
  { key: 'light', icon: Sun, uz: "Yorug'", ru: 'Светлая' },
  { key: 'dark', icon: Moon, uz: "Qorong'i", ru: 'Тёмная' },
  { key: 'system', icon: Monitor, uz: 'Tizim', ru: 'Системная' },
];

/** Saves a personal preference (language, theme) to the staff profile. */
export function usePreference() {
  const { applySession } = useAuth();
  return async (patch) => {
    const { data } = await api.put('/auth/profile', patch);
    applySession('staff', data);
    return data.user;
  };
}

/**
 * Route guard for the dashboards. It only decides what to RENDER — the backend
 * independently rejects every request the signed-in role is not allowed to make.
 */
export function RequireStaff({ role }) {
  const { staff, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!staff) return <Navigate to="/staff/login" replace state={{ from: location.pathname }} />;
  if (staff.role !== role) return <Navigate to={staffTarget(staff.role, location.pathname)} replace />;
  return <DashboardLayout />;
}

function DashboardLayout() {
  const { staff, logoutStaff } = useAuth();
  const { tt } = useUi();
  const navigate = useNavigate();
  const location = useLocation();
  const savePreference = usePreference();
  const [open, setOpen] = useState(false);
  const menu = menus(tt)[staff.role];
  const isSuper = staff.role === 'SUPER_ADMIN';
  const base = ROLE_HOME[staff.role];
  const theme = staff.theme || 'system';

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const logout = () => {
    logoutStaff();
    navigate('/staff/login', { replace: true });
  };
  const nextTheme = THEMES[(THEMES.findIndex((x) => x.key === theme) + 1) % THEMES.length];
  const ThemeIcon = THEMES.find((x) => x.key === theme)?.icon || Monitor;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-4">
        <Logo size={32} />
        <button type="button" className="icon-btn lg:hidden" onClick={() => setOpen(false)} aria-label={tt('Yopish', 'Закрыть')}>
          <X size={18} />
        </button>
      </div>
      <div className="px-5 pb-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-gold-dark">{isSuper ? tt('Super admin', 'Супер-админ') : tt('Admin paneli', 'Панель админа')}</div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {menu.map(({ to, label, icon: Icon, end, tag }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('group relative flex min-h-[40px] items-center gap-2.5 rounded-lg px-3 text-[13.5px] font-medium transition-all duration-200 ease-soft', isActive ? 'bg-primary text-on-primary shadow-card' : 'text-ink/70 hover:translate-x-0.5 hover:bg-muted hover:text-ink')}>
            <Icon size={17} strokeWidth={1.9} />
            <span className="truncate">{label}</span>
            {tag && <span className="ml-auto rounded bg-gold-soft px-1.5 py-0.5 text-[9px] font-bold uppercase text-gold-dark">{tag}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-line p-3">
        <Link to="/" className="flex min-h-[40px] items-center gap-2.5 rounded-lg px-3 text-[13.5px] font-medium text-ink/70 transition hover:bg-muted hover:text-ink">
          <Store size={17} strokeWidth={1.9} /> {tt("Do'konni ochish", 'Открыть магазин')}
        </Link>
        <button type="button" onClick={logout} className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-[13.5px] font-medium text-danger transition hover:bg-danger-soft">
          <LogOut size={17} strokeWidth={1.9} /> {tt('Chiqish', 'Выйти')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[244px] border-r border-line bg-surface lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-black/45 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[268px] animate-slide-left bg-surface shadow-pop">{sidebar}</aside>
        </div>
      )}

      <div className="lg:pl-[244px]">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-surface/90 px-4 py-2.5 backdrop-blur-md pt-safe sm:px-6">
          <button type="button" className="icon-btn border border-line lg:hidden" onClick={() => setOpen(true)} aria-label={tt('Menyu', 'Меню')}>
            <Menu size={18} />
          </button>
          <Badge tone="gold">{tt("DEMO MA'LUMOTLAR", 'ДЕМО-ДАННЫЕ')}</Badge>
          <button type="button" className="icon-btn ml-auto" onClick={() => savePreference({ theme: nextTheme.key }).catch(() => {})} title={`${tt('Mavzu', 'Тема')}: ${tt(THEMES.find((x) => x.key === theme).uz, THEMES.find((x) => x.key === theme).ru)}`} aria-label={tt('Mavzuni almashtirish', 'Сменить тему')}>
            <ThemeIcon key={theme} size={18} className="animate-pop-in" />
          </button>
          <Link to={`${base}/settings`} className="flex items-center gap-2.5 rounded-lg py-1 pl-2 pr-1 transition hover:bg-muted">
            <span className="hidden text-right leading-tight sm:block">
              <span className="block text-[13px] font-bold">{staff.fullName}</span>
              <span className="block text-[11px] text-sub">{isSuper ? tt('Super admin', 'Супер-админ') : tt('Admin', 'Админ')} · {staff.login}</span>
            </span>
            <Avatar src={staff.avatar} name={staff.fullName} size={36} />
          </Link>
        </header>

        {staff.mustChangePassword && (
          <div className="flex animate-drop-in flex-wrap items-center gap-2 border-b border-gold/30 bg-gold-soft px-4 py-2.5 text-[13px] font-medium text-gold-dark sm:px-6">
            <KeyRound size={16} /> {tt('Siz vaqtinchalik paroldan foydalanyapsiz.', 'Вы используете временный пароль.')}
            <Link to={`${base}/settings`} className="font-bold underline">{tt("Hozir o'zgartirish", 'Изменить сейчас')}</Link>
          </div>
        )}

        <main key={location.pathname} className="dash-main mx-auto w-full min-w-0 max-w-[1400px] animate-[rise_.4s_cubic-bezier(0.22,0.61,0.36,1)_backwards] px-4 py-5 sm:px-6 sm:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[13px] text-sub">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, delta, icon: Icon, delay = 0 }) {
  return (
    <Reveal delay={delay} className="card p-4 transition-shadow duration-300 hover:shadow-card">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-sub">
        <span>{label}</span>
        {Icon && (
          <span className="grid h-7 w-7 place-items-center rounded-md bg-gold-soft text-gold-dark">
            <Icon size={15} />
          </span>
        )}
      </div>
      <div className="mt-1.5 break-words text-[19px] font-extrabold leading-tight tracking-tight sm:text-[23px]">{value}</div>
      <div className="mt-1 min-h-[16px] text-[11.5px] text-sub">
        {typeof delta === 'number' && (
          <span className={cx('mr-1.5 font-bold', delta >= 0 ? 'text-ok' : 'text-danger')}>
            {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}%
          </span>
        )}
        {hint}
      </div>
    </Reveal>
  );
}

export function Panel({ title, action, children, className = '' }) {
  return (
    <section className={cx('card p-4 sm:p-5', className)}>
      {(title || action) && (
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h2 className="text-sm font-bold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
