// Pages available to the SUPER_ADMIN only: business analytics and admin management.
// Everything about products/orders here is READ-ONLY by design. Texts: Uzbek / Russian.
import { createContext, useContext, useMemo, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Activity, CheckCircle2, ChevronRight, Clock, Copy, Download, History, KeyRound, Package, Pencil, Plus, Power, Receipt, ShoppingBag, UserCog, Users, Wallet, XCircle } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useUi } from '../../context/UiContext';
import { useFetch } from '../../hooks/useFetch';
import { PageHeader, Panel, StatCard } from '../../layouts/DashboardLayout';
import { BarList, TimeChart } from '../../components/Charts';
import { Avatar, Badge, EmptyState, ErrorBox, Field, Modal, PageLoader, Pagination, StatusBadge, Toggle } from '../../components/ui';
import { Select, useActivityText } from '../admin/Shared';
import { cx, downloadCsv, formatCompact, formatDateTime, formatNumber, formatPrice, imageUrl } from '../../utils/format';

// ───────────────────────────── Shared date range ─────────────────────────────

const RANGES = [
  { key: 'today', uz: 'Bugun', ru: 'Сегодня' },
  { key: '7d', uz: '7 kun', ru: '7 дней' },
  { key: '30d', uz: '30 kun', ru: '30 дней' },
  { key: '90d', uz: '90 kun', ru: '90 дней' },
  { key: 'custom', uz: 'Oraliq', ru: 'Период' },
];
const isoDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const AnalyticsContext = createContext(null);
const useAnalytics = () => useContext(AnalyticsContext);

/** Keeps the selected date range while the Super Admin moves between Overview / Analytics / Sales Reports. */
export function AnalyticsScope() {
  const [range, setRange] = useState('30d');
  const [custom, setCustom] = useState(() => ({ from: isoDay(new Date(Date.now() - 13 * 86400000)), to: isoDay(new Date()) }));
  const params = range === 'custom' ? { range, from: custom.from, to: custom.to } : { range };
  const query = useFetch('/analytics', params);
  const value = useMemo(() => ({ range, setRange, custom, setCustom, ...query }), [range, custom, query.data, query.loading, query.error]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <AnalyticsContext.Provider value={value}>
      <Outlet />
    </AnalyticsContext.Provider>
  );
}

function RangePicker() {
  const { tt } = useUi();
  const { range, setRange, custom, setCustom } = useAnalytics();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1">
        {RANGES.map((r) => (
          <button key={r.key} type="button" onClick={() => setRange(r.key)} className={cx('whitespace-nowrap rounded-md px-3 py-1.5 text-[12.5px] font-bold transition duration-200', range === r.key ? 'bg-primary text-on-primary shadow-card' : 'text-ink/65 hover:bg-muted hover:text-ink')}>
            {tt(r.uz, r.ru)}
          </button>
        ))}
      </div>
      {range === 'custom' && (
        <div className="flex animate-drop-in items-center gap-1.5">
          <input type="date" className="input !w-auto !py-1.5" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} aria-label={tt('Boshlanish', 'С')} />
          <span className="text-sub">—</span>
          <input type="date" className="input !w-auto !py-1.5" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} aria-label={tt('Tugash', 'По')} />
        </div>
      )}
    </div>
  );
}

function AnalyticsPage({ title, subtitle, children }) {
  const { tt } = useUi();
  const { data, loading, error, reload } = useAnalytics();
  return (
    <>
      <PageHeader title={title} subtitle={data ? `${subtitle} · ${data.range.fromDay} — ${data.range.toDay}` : subtitle}>
        <RangePicker />
      </PageHeader>
      {error && <div className="mb-4"><ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} /></div>}
      {!data ? !error && <PageLoader /> : <div className={cx('transition-opacity duration-300', loading && 'opacity-50')}>{children(data)}</div>}
    </>
  );
}

const ProductCell = ({ p }) => (
  <div className="flex items-center gap-2.5">
    {p.image ? <img src={imageUrl(p.image)} alt="" className="h-10 w-[30px] shrink-0 rounded bg-photo object-cover" /> : <span className="h-10 w-[30px] shrink-0 rounded bg-muted" />}
    <span className="min-w-0"><span className="block max-w-[240px] truncate font-semibold">{p.name}</span>{p.category && <span className="block text-xs text-sub">{p.category}</span>}</span>
  </div>
);

const Mini = ({ label, value }) => (
  <div className="rounded-lg bg-muted px-3 py-2.5"><div className="text-[11.5px] text-sub">{label}</div><div className="mt-0.5 text-base font-extrabold">{value}</div></div>
);

// ───────────────────────────── Overview ─────────────────────────────

export function Overview() {
  const { tt, statusLabel } = useUi();
  const { describe } = useActivityText();
  const more = (to) => <Link to={to} className="text-[13px] font-bold text-gold-dark">{tt('Barchasi', 'Все')} →</Link>;
  const pcs = tt('dona', 'шт.');
  return (
    <AnalyticsPage title={tt("Umumiy ko'rinish", 'Обзор')} subtitle={tt('Biznes xulosasi', 'Сводка по бизнесу')}>
      {(a) => {
        const s = a.summary;
        const vs = tt('oldingi davrga nisbatan', 'к прошлому периоду');
        return (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              <StatCard label={tt('Jami tushum', 'Выручка')} value={formatPrice(s.revenue)} delta={s.revenueDelta} hint={vs} icon={Wallet} />
              <StatCard delay={50} label={tt('Jami buyurtmalar', 'Всего заказов')} value={formatNumber(s.orders)} delta={s.ordersDelta} hint={vs} icon={ShoppingBag} />
              <StatCard delay={100} label={tt("O'rtacha chek", 'Средний чек')} value={formatPrice(s.avgOrderValue)} delta={s.avgOrderValueDelta} icon={Receipt} />
              <StatCard delay={150} label={tt('Jarayondagi buyurtmalar', 'Заказы в работе')} value={s.pendingOrders} hint={tt("yangi → jo'natilgan", 'новые → отправленные')} icon={Clock} />
              <StatCard delay={200} label={tt('Yakunlangan', 'Завершённые')} value={s.completedOrders} hint={`${s.completionRate}%`} icon={CheckCircle2} />
              <StatCard label={tt('Bekor qilingan', 'Отменённые')} value={s.cancelledOrders} hint={`${s.cancellationRate}%`} icon={XCircle} />
              <StatCard delay={50} label={tt('Jami mahsulotlar', 'Всего товаров')} value={s.totalProducts} hint={tt(`${s.activeProducts} tasi faol`, `Активных: ${s.activeProducts}`)} icon={Package} />
              <StatCard delay={100} label={tt('Jami mijozlar', 'Всего клиентов')} value={s.totalCustomers} hint={tt(`davrda ${a.customers.newCustomers} ta yangi`, `Новых за период: ${a.customers.newCustomers}`)} icon={Users} />
              <StatCard delay={150} label={tt('Faol adminlar', 'Активные админы')} value={s.activeAdmins} hint={tt(`jami ${s.totalAdmins} ta hisob`, `Всего аккаунтов: ${s.totalAdmins}`)} icon={UserCog} />
              <StatCard delay={200} label={tt('Sotilgan dona', 'Продано единиц')} value={formatNumber(s.unitsSold)} hint={tt(`buyurtmaga ${s.avgItemsPerOrder}`, `${s.avgItemsPerOrder} на заказ`)} icon={Activity} />
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              <Panel title={tt("Tushum, so'm (bekor qilinganlarsiz)", 'Выручка, сум (без отменённых)')}>
                <TimeChart data={a.series.map((d) => ({ label: d.label, value: d.revenue }))} type="line" valueLabel="so'm" />
              </Panel>
              <Panel title={tt('Berilgan buyurtmalar', 'Оформленные заказы')}>
                <TimeChart data={a.series.map((d) => ({ label: d.label, value: d.orders }))} type="bar" format={(v) => String(Math.round(v * 10) / 10)} valueLabel={tt('ta', 'шт.')} />
              </Panel>
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-3">
              <Panel title={tt("Kategoriyalar bo'yicha savdo", 'Продажи по категориям')}>
                <BarList rows={a.salesByCategory.map((c) => ({ label: c.name, value: c.revenue, hint: `${c.share}%` }))} />
              </Panel>
              <Panel title={tt("Eng ko'p sotilganlar", 'Лидеры продаж')} action={more('/super/analytics')}>
                <RankList rows={a.bestSellers} pcs={pcs} empty={tt("Bu davrda savdo bo'lmagan.", 'За период продаж нет.')} />
              </Panel>
              <Panel title={tt('Eng kam sotilganlar', 'Аутсайдеры продаж')}>
                <RankList rows={a.leastSellers} pcs={pcs} empty="—" />
              </Panel>
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-3">
              <Panel title={tt(`Kam qolgan mahsulotlar (≤ ${a.lowStockThreshold})`, `Мало на складе (≤ ${a.lowStockThreshold})`)}>
                {a.lowStock.length === 0 ? <p className="py-6 text-center text-sm text-sub">{tt("Kam qolgan mahsulot yo'q.", 'Таких товаров нет.')}</p> : (
                  <ul className="divide-y divide-line">
                    {a.lowStock.slice(0, 7).map((p) => (
                      <li key={p.productId} className="flex items-center justify-between gap-3 py-2 text-[13px]"><span className="truncate font-medium">{p.name}</span>{p.stock === 0 ? <Badge tone="red">{tt('Tugagan', 'Нет')}</Badge> : <Badge tone="amber">{p.stock} {pcs}</Badge>}</li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title={tt("So'nggi buyurtmalar", 'Последние заказы')} action={more('/super/orders')}>
                <ul className="divide-y divide-line">
                  {a.recentOrders.slice(0, 7).map((o) => (
                    <li key={o.id}>
                      <Link to={`/super/orders/${o.id}`} className="block py-2.5 text-[13px] transition hover:text-gold-dark">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">{o.orderNumber}</span>
                          <StatusBadge status={o.status} label={statusLabel(o.status)} />
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-sub">{o.customerName}</span>
                          <span className="whitespace-nowrap font-semibold text-ink">{formatPrice(o.total)}</span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title={tt("Adminlarning so'nggi amallari", 'Последние действия админов')} action={more('/super/activity')}>
                <ul className="divide-y divide-line">
                  {a.recentActivities.slice(0, 7).map((x) => (
                    <li key={x._id} className="py-2 text-[13px]"><span className="font-bold">{x.admin?.fullName || '—'}</span> <span className="text-ink/80">· {describe(x)}</span><div className="text-xs text-sub">{formatDateTime(x.createdAt)}</div></li>
                  ))}
                </ul>
              </Panel>
            </div>
          </>
        );
      }}
    </AnalyticsPage>
  );
}

function RankList({ rows, pcs, empty }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-sub">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((p) => (
        <li key={p.productId} className="flex items-center gap-2.5 py-2 text-[13px]">
          <span className="w-7 shrink-0 text-center text-xs font-extrabold text-gold-dark">#{p.rank}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
          <span className="whitespace-nowrap font-bold">{p.unitsSold} {pcs}</span>
        </li>
      ))}
    </ul>
  );
}

// ───────────────────────────── Analytics ─────────────────────────────

export function Analytics() {
  const { tt, statusLabel } = useUi();
  const [sort, setSort] = useState('rank');
  return (
    <AnalyticsPage title={tt('Analitika', 'Аналитика')} subtitle={tt('Mahsulotlar, buyurtmalar va mijozlar', 'Товары, заказы и клиенты')}>
      {(a) => {
        const rows = [...a.productPerformance].sort((x, y) => (sort === 'revenue' ? y.revenue - x.revenue : sort === 'stock' ? (x.stock ?? 1e9) - (y.stock ?? 1e9) : x.rank - y.rank));
        const c = a.customers;
        return (
          <>
            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <Panel title={tt('Buyurtmalar analitikasi', 'Аналитика заказов')}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Mini label={tt('Buyurtmalar', 'Заказы')} value={a.summary.orders} />
                  <Mini label={tt("O'rtacha chek", 'Средний чек')} value={formatCompact(a.summary.avgOrderValue)} />
                  <Mini label={tt('Yakunlanish ulushi', 'Доля завершённых')} value={`${a.summary.completionRate}%`} />
                  <Mini label={tt('Bekor qilish ulushi', 'Доля отмен')} value={`${a.summary.cancellationRate}%`} />
                </div>
                <ul className="mt-4 divide-y divide-line md:hidden">
                  {a.statusBreakdown.map((s) => (
                    <li key={s.status} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                      <span className="min-w-0">
                        <StatusBadge status={s.status} label={statusLabel(s.status)} />
                        <span className="mt-1 block text-xs text-sub">{s.count} {tt('ta', 'шт.')} · {a.summary.orders ? Math.round((s.count / a.summary.orders) * 1000) / 10 : 0}%</span>
                      </span>
                      <span className="whitespace-nowrap font-bold">{formatPrice(s.total)}</span>
                    </li>
                  ))}
                </ul>
                <table className="table-base mt-4 hidden md:table">
                  <thead><tr><th>{tt('Holat', 'Статус')}</th><th>{tt('Buyurtmalar', 'Заказы')}</th><th>{tt('Ulush', 'Доля')}</th><th className="text-right">{tt('Summa', 'Сумма')}</th></tr></thead>
                  <tbody>
                    {a.statusBreakdown.map((s) => (
                      <tr key={s.status}>
                        <td><StatusBadge status={s.status} label={statusLabel(s.status)} /></td>
                        <td>{s.count}</td>
                        <td>{a.summary.orders ? Math.round((s.count / a.summary.orders) * 1000) / 10 : 0}%</td>
                        <td className="whitespace-nowrap text-right font-semibold">{formatPrice(s.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
              <Panel title={tt('Mijozlar statistikasi', 'Статистика клиентов')}>
                <div className="grid grid-cols-2 gap-3">
                  <Mini label={tt('Jami mijozlar', 'Всего клиентов')} value={c.totalCustomers} />
                  <Mini label={tt('Davrda yangi', 'Новых за период')} value={c.newCustomers} />
                  <Mini label={tt('Davrda xarid qilgan', 'Покупателей за период')} value={c.activeCustomers} />
                  <Mini label={tt('Qayta xarid qilgan', 'Повторные покупатели')} value={`${c.returningCustomers} (${c.repeatRate}%)`} />
                  <Mini label={tt('Birinchi marta', 'Впервые купили')} value={c.firstTimeBuyers} />
                  <Mini label={tt("O'rtacha xarid", 'Средние траты')} value={formatCompact(c.avgSpendPerCustomer)} />
                </div>
              </Panel>
            </div>

            <Panel title={tt("Mahsulotlar ko'rsatkichlari", 'Показатели товаров')} className="mt-4" action={
              <Select value={sort} onChange={setSort} label={tt('Saralash', 'Сортировка')}>
                <option value="rank">{tt("Sotilgan soni bo'yicha", 'По количеству продаж')}</option>
                <option value="revenue">{tt("Tushum bo'yicha", 'По выручке')}</option>
                <option value="stock">{tt("Qoldiq bo'yicha", 'По остатку')}</option>
              </Select>
            }>
              <ul className="-mx-4 divide-y divide-line sm:-mx-5 md:hidden">
                {rows.map((p) => (
                  <li key={p.productId} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <span className="w-8 shrink-0 text-center text-xs font-extrabold text-gold-dark">#{p.rank}</span>
                    <div className="min-w-0 flex-1"><ProductCell p={p} /></div>
                    <div className="shrink-0 text-right text-[13px]">
                      <div className="whitespace-nowrap font-bold">{formatPrice(p.revenue)}</div>
                      <div className="mt-0.5 flex items-center justify-end gap-1 text-xs text-sub">
                        {p.unitsSold} {tt('dona', 'шт.')} ·
                        {p.deleted ? <Badge>{tt("O'chirilgan", 'Удалён')}</Badge> : p.stock === 0 ? <Badge tone="red">{tt('Tugagan', 'Нет')}</Badge> : p.stock <= a.lowStockThreshold ? <Badge tone="amber">{p.stock}</Badge> : <span>{tt('qoldiq', 'ост.')} {p.stock}</span>}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="table-base min-w-[640px]">
                  <thead><tr><th>{tt("O'rin", 'Место')}</th><th>{tt('Mahsulot', 'Товар')}</th><th>{tt('Sotilgan', 'Продано')}</th><th>{tt('Tushum', 'Выручка')}</th><th>{tt('Qoldiq', 'Остаток')}</th></tr></thead>
                  <tbody>
                    {rows.map((p) => (
                      <tr key={p.productId}>
                        <td className="font-extrabold text-gold-dark">#{p.rank}</td>
                        <td><ProductCell p={p} /></td>
                        <td>{p.unitsSold}</td>
                        <td className="whitespace-nowrap font-semibold">{formatPrice(p.revenue)}</td>
                        <td>{p.deleted ? <Badge>{tt("O'chirilgan", 'Удалён')}</Badge> : p.stock === 0 ? <Badge tone="red">{tt('Tugagan', 'Нет')}</Badge> : p.stock <= a.lowStockThreshold ? <Badge tone="amber">{p.stock}</Badge> : p.stock}{!p.deleted && !p.isActive && <span className="ml-1.5"><Badge>{tt('Nofaol', 'Скрыт')}</Badge></span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel title={tt('Davrning eng faol mijozlari', 'Лучшие клиенты за период')} className="mt-4">
              {c.topCustomers.length === 0 ? <p className="py-6 text-center text-sm text-sub">{tt("Bu davrda xarid bo'lmagan.", 'За период покупок нет.')}</p> : (
                <>
                <ul className="-mx-4 divide-y divide-line sm:-mx-5 md:hidden">
                  {c.topCustomers.map((x) => (
                    <li key={x.customerId}>
                      <Link to={`/super/customers/${x.customerId}`} className="flex items-center gap-3 px-4 py-2.5 transition active:bg-muted sm:px-5">
                        <Avatar name={x.name} size={34} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[14px] font-semibold">{x.name}</div>
                          <div className="truncate text-xs text-sub">{x.phone || '—'}</div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="whitespace-nowrap text-[13px] font-bold">{formatPrice(x.spent)}</div>
                          <div className="text-xs text-sub">{tt(`${x.orders} ta buyurtma`, `заказов: ${x.orders}`)}</div>
                        </div>
                        <ChevronRight size={16} className="shrink-0 text-sub" />
                      </Link>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="table-base min-w-[520px]">
                    <thead><tr><th>{tt('Mijoz', 'Клиент')}</th><th>{tt('Telefon', 'Телефон')}</th><th>{tt('Buyurtmalar', 'Заказы')}</th><th>{tt('Xarid summasi', 'Сумма покупок')}</th><th>{tt('Oxirgi buyurtma', 'Последний заказ')}</th></tr></thead>
                    <tbody>
                      {c.topCustomers.map((x) => (
                        <tr key={x.customerId}>
                          <td><Link to={`/super/customers/${x.customerId}`} className="font-semibold hover:text-gold-dark">{x.name}</Link></td>
                          <td>{x.phone || '—'}</td><td>{x.orders}</td><td className="whitespace-nowrap font-semibold">{formatPrice(x.spent)}</td><td className="text-sub">{formatDateTime(x.lastOrderAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </Panel>
          </>
        );
      }}
    </AnalyticsPage>
  );
}

// ───────────────────────────── Sales reports ─────────────────────────────

export function SalesReports() {
  const { tt } = useUi();
  return (
    <AnalyticsPage title={tt('Savdo hisobotlari', 'Отчёты о продажах')} subtitle={tt("Davr, kategoriya va mahsulot bo'yicha", 'По периодам, категориям и товарам')}>
      {(a) => {
        const period = a.series.filter((d) => d.orders > 0).reverse();
        const sold = a.productPerformance.filter((p) => p.unitsSold > 0);
        const name = `${a.range.fromDay}_${a.range.toDay}`;
        const csvButton = (onClick) => <button type="button" className="btn-outline btn-sm" onClick={onClick}><Download size={15} /> CSV</button>;
        const H = { period: tt('Davr', 'Период'), orders: tt('Buyurtmalar', 'Заказы'), cancelled: tt('Bekor qilingan', 'Отменено'), revenue: tt('Tushum', 'Выручка'), category: tt('Kategoriya', 'Категория'), units: tt('Dona', 'Шт.'), share: tt('Ulush', 'Доля'), product: tt('Mahsulot', 'Товар'), stock: tt('Qoldiq', 'Остаток') };
        return (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label={H.revenue} value={formatPrice(a.summary.revenue)} delta={a.summary.revenueDelta} />
              <StatCard delay={70} label={H.orders} value={a.summary.orders} delta={a.summary.ordersDelta} />
              <StatCard delay={140} label={tt('Sotilgan dona', 'Продано единиц')} value={formatNumber(a.summary.unitsSold)} />
              <StatCard delay={210} label={tt("O'rtacha chek", 'Средний чек')} value={formatPrice(a.summary.avgOrderValue)} />
            </div>
            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              <Panel title={a.range.granularity === 'hour' ? tt("Soatlar bo'yicha savdo", 'Продажи по часам') : tt("Kunlar bo'yicha savdo", 'Продажи по дням')} action={csvButton(() => downloadCsv(`gentleman-davr_${name}.csv`, [H.period, H.orders, H.cancelled, `${H.revenue} (UZS)`], a.series.map((d) => [d.label, d.orders, d.cancelled, d.revenue])))}>
                <ul className="-mx-4 max-h-[420px] divide-y divide-line overflow-y-auto sm:-mx-5 md:hidden">
                  {period.map((d) => (
                    <li key={d.key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] sm:px-5">
                      <span className="min-w-0">
                        <span className="block font-semibold">{d.label}</span>
                        <span className="block text-xs text-sub">{d.orders} {tt('ta buyurtma', 'заказов')}{d.cancelled ? ` · ${d.cancelled} ${tt('bekor', 'отмен')}` : ''}</span>
                      </span>
                      <span className="whitespace-nowrap font-bold">{formatPrice(d.revenue)}</span>
                    </li>
                  ))}
                </ul>
                <div className="hidden max-h-[420px] overflow-auto md:block">
                  <table className="table-base">
                    <thead className="sticky top-0 bg-surface"><tr><th>{H.period}</th><th>{H.orders}</th><th>{H.cancelled}</th><th className="text-right">{H.revenue}</th></tr></thead>
                    <tbody>
                      {period.map((d) => <tr key={d.key}><td>{d.label}</td><td>{d.orders}</td><td>{d.cancelled || '—'}</td><td className="whitespace-nowrap text-right font-semibold">{formatPrice(d.revenue)}</td></tr>)}
                    </tbody>
                  </table>
                </div>
                {period.length === 0 && <EmptyState title={tt("Bu davrda savdo bo'lmagan", 'За период продаж нет')} />}
              </Panel>
              <Panel title={tt("Kategoriyalar bo'yicha savdo", 'Продажи по категориям')} action={csvButton(() => downloadCsv(`gentleman-kategoriya_${name}.csv`, [H.category, H.units, `${H.revenue} (UZS)`, `${H.share} %`], a.salesByCategory.map((c) => [c.name, c.units, c.revenue, c.share])))}>
                <ul className="-mx-4 divide-y divide-line sm:-mx-5 md:hidden">
                  {a.salesByCategory.map((c) => (
                    <li key={c.categoryId || c.name} className="px-4 py-2.5 text-[13px] sm:px-5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate font-semibold">{c.name}</span>
                        <span className="whitespace-nowrap font-bold">{formatPrice(c.revenue)}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-sub">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-gold" style={{ width: `${Math.min(100, c.share)}%` }} /></span>
                        <span className="whitespace-nowrap">{c.units} {tt('dona', 'шт.')} · {c.share}%</span>
                      </div>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] font-extrabold sm:px-5">
                    <span>{tt('Jami', 'Итого')} · {a.summary.unitsSold} {tt('dona', 'шт.')}</span>
                    <span className="whitespace-nowrap">{formatPrice(a.summary.revenue)}</span>
                  </li>
                </ul>
                <table className="table-base hidden md:table">
                  <thead><tr><th>{H.category}</th><th>{H.units}</th><th>{H.share}</th><th className="text-right">{H.revenue}</th></tr></thead>
                  <tbody>
                    {a.salesByCategory.map((c) => <tr key={c.categoryId || c.name}><td className="font-semibold">{c.name}</td><td>{c.units}</td><td>{c.share}%</td><td className="whitespace-nowrap text-right font-semibold">{formatPrice(c.revenue)}</td></tr>)}
                    <tr><td className="font-extrabold">{tt('Jami', 'Итого')}</td><td className="font-extrabold">{a.summary.unitsSold}</td><td>100%</td><td className="whitespace-nowrap text-right font-extrabold">{formatPrice(a.summary.revenue)}</td></tr>
                  </tbody>
                </table>
              </Panel>
            </div>
            <Panel title={`${tt("Mahsulotlar bo'yicha savdo", 'Продажи по товарам')} (${sold.length})`} className="mt-4" action={csvButton(() => downloadCsv(`gentleman-mahsulot_${name}.csv`, ['#', H.product, H.category, H.units, `${H.revenue} (UZS)`, H.stock], a.productPerformance.map((p) => [p.rank, p.name, p.category, p.unitsSold, p.revenue, p.stock ?? ''])))}>
              <ul className="-mx-4 divide-y divide-line sm:-mx-5 md:hidden">
                {sold.map((p) => (
                  <li key={p.productId} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <span className="w-6 shrink-0 text-center text-xs text-sub">{p.rank}</span>
                    <div className="min-w-0 flex-1"><ProductCell p={p} /></div>
                    <div className="shrink-0 text-right text-[13px]">
                      <div className="whitespace-nowrap font-bold">{formatPrice(p.revenue)}</div>
                      <div className="text-xs text-sub">{p.unitsSold} {tt('dona', 'шт.')}</div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="table-base min-w-[560px]">
                  <thead><tr><th>#</th><th>{H.product}</th><th>{H.units}</th><th>{tt("O'rtacha narx", 'Средняя цена')}</th><th className="text-right">{H.revenue}</th></tr></thead>
                  <tbody>
                    {sold.map((p) => <tr key={p.productId}><td className="text-sub">{p.rank}</td><td><ProductCell p={p} /></td><td>{p.unitsSold}</td><td className="whitespace-nowrap">{formatPrice(p.revenue / p.unitsSold)}</td><td className="whitespace-nowrap text-right font-semibold">{formatPrice(p.revenue)}</td></tr>)}
                  </tbody>
                </table>
              </div>
            </Panel>
          </>
        );
      }}
    </AnalyticsPage>
  );
}

// ───────────────────────────── Admin management ─────────────────────────────

const emptyAdmin = { fullName: '', username: '', login: '', password: '', confirmPassword: '', phone: '', isActive: true };
const randomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `${[...bytes].map((b) => chars[b % chars.length]).join('')}A7`;
};

function CredentialsModal({ credentials, onClose }) {
  const { tt, toast } = useUi();
  if (!credentials) return null;
  const text = `GENTLEMAN\nLogin: ${credentials.login}\n${tt('Parol', 'Пароль')}: ${credentials.password}`;
  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(tt('Nusxa olindi', 'Скопировано'));
    } catch (_) {
      toast(tt("Nusxa olib bo'lmadi — matnni qo'lda belgilang", 'Не удалось скопировать — выделите текст вручную'), 'error');
    }
  };
  return (
    <Modal open onClose={onClose} title={credentials.reset ? tt('Yangi vaqtinchalik parol', 'Новый временный пароль') : tt('Admin hisobi yaratildi', 'Аккаунт админа создан')} footer={<><button type="button" className="btn-outline" onClick={() => copy(text)}><Copy size={16} /> {tt('Ikkalasidan nusxa', 'Копировать оба')}</button><button type="button" className="btn-primary" onClick={onClose}>{tt('Saqlab oldim', 'Я сохранил')}</button></>}>
      <div className="rounded-lg border border-gold/30 bg-gold-soft px-3.5 py-3 text-[13px] text-gold-dark">
        {tt("Bu ma'lumotlar faqat bir marta ko'rsatiladi. Parol bazada shifrlangan holda saqlanadi va uni qayta ko'rib bo'lmaydi. Nusxa olib, adminga bering.", 'Эти данные показываются только один раз. Пароль хранится в зашифрованном виде, увидеть его снова нельзя. Скопируйте и передайте админу.')}
      </div>
      {[['Login', credentials.login], [tt('Vaqtinchalik parol', 'Временный пароль'), credentials.password]].map(([label, value]) => (
        <div key={label} className="mt-3">
          <div className="label">{label}</div>
          <div className="flex gap-2">
            <code className="flex-1 select-all break-all rounded-lg bg-muted px-3.5 py-2.5 font-mono text-sm font-bold">{value}</code>
            <button type="button" className="btn-outline" onClick={() => copy(value)} aria-label={tt('Nusxa olish', 'Копировать')}><Copy size={16} /></button>
          </div>
        </div>
      ))}
      <p className="mt-3 text-xs text-sub">{tt("Admin /staff/login sahifasi orqali kiradi va vaqtinchalik parolni o'zgartirishi so'raladi.", 'Админ входит через /staff/login, и ему предложат сменить временный пароль.')}</p>
    </Modal>
  );
}

export function AdminManagement() {
  const { tt, toast } = useUi();
  const { describe } = useActivityText();
  const { data, loading, error, reload } = useFetch('/admins');
  const [form, setForm] = useState(null); // create or edit
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [history, setHistory] = useState(null);
  const failed = (e) => toast(errorMessage(e, tt("Amalni bajarib bo'lmadi", 'Не удалось выполнить')), 'error');

  const openHistory = async (admin) => {
    setHistory({ admin, items: null });
    try {
      const res = await api.get(`/admins/${admin.id}`);
      setHistory({ admin, items: res.data.activity });
    } catch (e) {
      failed(e);
      setHistory(null);
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.id && form.password !== form.confirmPassword) return setFormError(tt('Parollar mos kelmadi.', 'Пароли не совпадают.'));
    if (!form.id && (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))) return setFormError(tt("Parol kamida 8 ta belgi bo'lib, harf va raqamdan iborat bo'lishi kerak.", 'Пароль: минимум 8 символов, буква и цифра.'));
    setBusy(true);
    try {
      if (form.id) {
        await api.put(`/admins/${form.id}`, { fullName: form.fullName, username: form.username, login: form.login, phone: form.phone });
        toast(tt("Admin ma'lumotlari saqlandi", 'Данные админа сохранены'));
      } else {
        const res = await api.post('/admins', form);
        setCredentials(res.data.credentials);
      }
      setForm(null);
      reload();
    } catch (err) {
      setFormError(err.response?.status === 409 ? tt('Bu login yoki foydalanuvchi nomi band.', 'Этот логин или имя пользователя уже заняты.') : errorMessage(err, tt("Saqlab bo'lmadi", 'Не удалось сохранить')));
    } finally {
      setBusy(false);
    }
    return undefined;
  };
  const toggle = async (admin) => {
    try {
      await api.patch(`/admins/${admin.id}/status`, { isActive: !admin.isActive });
      toast(admin.isActive ? tt("Hisob o'chirib qo'yildi — admin darhol tizimdan chiqariladi", 'Аккаунт отключён — админ сразу выйдет из системы') : tt('Hisob faollashtirildi', 'Аккаунт активирован'));
      reload();
    } catch (e) {
      failed(e);
    }
  };
  const reset = async () => {
    try {
      const res = await api.post(`/admins/${resetFor.id}/reset-password`, {});
      setCredentials({ ...res.data.credentials, reset: true });
      setResetFor(null);
      reload();
    } catch (e) {
      failed(e);
    }
  };
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <>
      <PageHeader title={tt('Adminlar', 'Администраторы')} subtitle={tt('Oddiy admin hisoblarini yaratish va boshqarish', 'Создание и управление аккаунтами админов')}>
        <button type="button" className="btn-primary" onClick={() => { setFormError(''); setForm({ ...emptyAdmin }); }}><Plus size={17} /> {tt('Admin yaratish', 'Создать админа')}</button>
      </PageHeader>
      {error && <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />}
      <Panel className="!p-0">
        {loading && !data ? <PageLoader /> : (
          <>
          <ul className="divide-y divide-line md:hidden">
            {data?.admins.map((a) => (
              <li key={a.id} className="px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar src={a.avatar} name={a.fullName} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{a.fullName}</div>
                    <div className="truncate text-xs text-sub">@{a.username} · {tt('login', 'логин')}: <span className="font-mono">{a.login}</span></div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {a.isActive ? <Badge tone="green">{tt('Faol', 'Активен')}</Badge> : <Badge tone="red">{tt("O'chirilgan", 'Отключён')}</Badge>}
                    {a.mustChangePassword && <Badge tone="amber">{tt('Vaqtinchalik parol', 'Врем. пароль')}</Badge>}
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-muted px-3 py-2 text-[12px]">
                  <div className="min-w-0"><dt className="text-sub">{tt('Telefon', 'Телефон')}</dt><dd className="truncate font-medium">{a.phone || '—'}</dd></div>
                  <div className="min-w-0"><dt className="text-sub">{tt('Oxirgi kirish', 'Вход')}</dt><dd className="truncate font-medium">{a.lastLoginAt ? formatDateTime(a.lastLoginAt) : '—'}</dd></div>
                  <div className="min-w-0 text-right"><dt className="text-sub">{tt('Amallar', 'Действий')}</dt><dd className="font-medium">{a.actions}</dd></div>
                </dl>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  {[
                    { icon: History, label: tt('Tarix', 'История'), onClick: () => openHistory(a) },
                    { icon: Pencil, label: tt('Tahrir', 'Изменить'), onClick: () => { setFormError(''); setForm({ id: a.id, fullName: a.fullName, username: a.username || '', login: a.login, phone: a.phone || '' }); } },
                    { icon: KeyRound, label: tt('Parol', 'Пароль'), onClick: () => setResetFor(a) },
                    { icon: Power, label: a.isActive ? tt("O'chirish", 'Откл.') : tt('Yoqish', 'Вкл.'), onClick: () => toggle(a), tone: a.isActive ? 'text-danger' : 'text-ok' },
                  ].map(({ icon: Icon, label, onClick, tone }) => (
                    <button key={label} type="button" onClick={onClick} className={cx('flex flex-col items-center gap-1 rounded-lg border border-line py-2 text-[11px] font-semibold transition active:scale-95 active:bg-muted', tone || 'text-ink/80')}>
                      <Icon size={16} /> {label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="table-base min-w-[840px]">
              <thead><tr><th>{tt('Admin', 'Админ')}</th><th>Login</th><th>{tt('Telefon', 'Телефон')}</th><th>{tt('Holat', 'Статус')}</th><th>{tt('Oxirgi kirish', 'Последний вход')}</th><th>{tt('Amallar soni', 'Действий')}</th><th className="text-right">{tt('Boshqarish', 'Управление')}</th></tr></thead>
              <tbody>
                {data?.admins.map((a) => (
                  <tr key={a.id}>
                    <td><div className="flex items-center gap-2.5"><Avatar src={a.avatar} name={a.fullName} size={34} /><div><div className="font-semibold">{a.fullName}</div><div className="text-xs text-sub">@{a.username}</div></div></div></td>
                    <td className="font-mono text-[13px]">{a.login}</td>
                    <td className="whitespace-nowrap">{a.phone || '—'}</td>
                    <td><div className="flex flex-wrap gap-1">{a.isActive ? <Badge tone="green">{tt('Faol', 'Активен')}</Badge> : <Badge tone="red">{tt("O'chirilgan", 'Отключён')}</Badge>}{a.mustChangePassword && <Badge tone="amber">{tt('Vaqtinchalik parol', 'Врем. пароль')}</Badge>}</div></td>
                    <td className="whitespace-nowrap text-sub">{formatDateTime(a.lastLoginAt)}</td>
                    <td>{a.actions}</td>
                    <td>
                      <div className="flex justify-end gap-0.5">
                        <button type="button" title={tt('Faoliyat tarixi', 'История действий')} onClick={() => openHistory(a)} className="icon-btn !h-9 !w-9"><History size={16} /></button>
                        <button type="button" title={tt('Tahrirlash', 'Изменить')} onClick={() => { setFormError(''); setForm({ id: a.id, fullName: a.fullName, username: a.username || '', login: a.login, phone: a.phone || '' }); }} className="icon-btn !h-9 !w-9"><Pencil size={16} /></button>
                        <button type="button" title={tt('Parolni tiklash', 'Сбросить пароль')} onClick={() => setResetFor(a)} className="icon-btn !h-9 !w-9"><KeyRound size={16} /></button>
                        <button type="button" title={a.isActive ? tt("O'chirib qo'yish", 'Отключить') : tt('Faollashtirish', 'Активировать')} onClick={() => toggle(a)} className={cx('icon-btn !h-9 !w-9', a.isActive ? '!text-danger hover:!bg-danger-soft' : '!text-ok hover:!bg-ok-soft')}><Power size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.admins.length === 0 && <EmptyState title={tt("Hali admin hisoblari yo'q", 'Аккаунтов админов пока нет')} />}
          </>
        )}
      </Panel>
      <p className="mt-3 text-xs text-sub">{tt("Adminlar mahsulot, kategoriya, buyurtma va omborni boshqaradi. Ular bu bo'limga kira olmaydi, boshqa hisob yarata olmaydi va rolni o'zgartira olmaydi. Super admin hisobi bu ro'yxatda yo'q va bu yerdan o'zgartirilmaydi.", 'Админы управляют товарами, категориями, заказами и складом. Они не могут открыть этот раздел, создавать аккаунты и менять роли. Аккаунт супер-админа здесь не показан и не изменяется.')}</p>

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? tt('Adminni tahrirlash', 'Изменить админа') : tt('Admin hisobini yaratish', 'Создать аккаунт админа')} wide>
        {form && (
          <form onSubmit={submit} className="space-y-4">
            {formError && <ErrorBox message={formError} />}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tt('Ism va familiya', 'Имя и фамилия')}><input className="input" value={form.fullName} onChange={set('fullName')} required minLength={2} autoFocus /></Field>
              <Field label={tt('Foydalanuvchi nomi', 'Имя пользователя')} hint={tt("Faoliyat jurnalida ko'rinadi", 'Показывается в журнале действий')}><input className="input" value={form.username} onChange={set('username')} required pattern="[A-Za-z0-9._\-]{3,40}" autoCapitalize="none" /></Field>
              <Field label="Login" hint={tt('Tizimga kirish uchun', 'Для входа в систему')}><input className="input" value={form.login} onChange={set('login')} required pattern="[A-Za-z0-9._\-]{3,40}" autoCapitalize="none" autoComplete="off" /></Field>
              <Field label={tt('Telefon (ixtiyoriy)', 'Телефон (необязательно)')}><input className="input" type="tel" value={form.phone} onChange={set('phone')} placeholder="+998 90 123 45 67" /></Field>
              {!form.id && (
                <>
                  <Field label={tt('Parol', 'Пароль')} hint={tt('Kamida 8 ta belgi, harf va raqam', 'Минимум 8 символов, буква и цифра')}><input className="input font-mono" value={form.password} onChange={set('password')} required minLength={8} autoComplete="new-password" /></Field>
                  <Field label={tt('Parolni tasdiqlang', 'Подтвердите пароль')}><input className="input font-mono" value={form.confirmPassword} onChange={set('confirmPassword')} required autoComplete="new-password" /></Field>
                </>
              )}
            </div>
            {!form.id && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" className="btn-outline btn-sm" onClick={() => { const p = randomPassword(); setForm((f) => ({ ...f, password: p, confirmPassword: p })); }}><KeyRound size={15} /> {tt('Parol yaratish', 'Сгенерировать пароль')}</button>
                <Toggle checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label={tt('Hisob faol', 'Аккаунт активен')} />
              </div>
            )}
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" className="btn-outline" onClick={() => setForm(null)}>{tt('Bekor qilish', 'Отмена')}</button>
              <button type="submit" className="btn-primary" disabled={busy}>{form.id ? tt('Saqlash', 'Сохранить') : tt('Hisob yaratish', 'Создать аккаунт')}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={Boolean(resetFor)} onClose={() => setResetFor(null)} title={tt('Parol tiklansinmi?', 'Сбросить пароль?')} footer={<><button type="button" className="btn-outline" onClick={() => setResetFor(null)}>{tt('Bekor qilish', 'Отмена')}</button><button type="button" className="btn-primary" onClick={reset}>{tt('Yangi parol yaratish', 'Создать новый пароль')}</button></>}>
        <p className="text-sm">{tt(`${resetFor?.fullName} uchun yangi vaqtinchalik parol yaratiladi. Eski parol ishlamay qoladi va admin barcha qurilmalarda tizimdan chiqariladi.`, `Для ${resetFor?.fullName} будет создан новый временный пароль. Старый перестанет работать, админ выйдет из системы на всех устройствах.`)}</p>
      </Modal>

      <Modal open={Boolean(history)} onClose={() => setHistory(null)} title={`${tt('Faoliyat', 'Действия')} — ${history?.admin.fullName || ''}`} wide>
        {!history?.items ? <PageLoader /> : history.items.length === 0 ? <EmptyState title={tt("Hali faoliyat yo'q", 'Действий пока нет')} /> : (
          <ul className="divide-y divide-line">
            {history.items.map((x) => <li key={x._id} className="py-2.5 text-[13px]"><span className="font-medium">{describe(x)}</span><div className="mt-0.5 text-xs text-sub">{formatDateTime(x.createdAt)}</div></li>)}
          </ul>
        )}
      </Modal>
      <CredentialsModal credentials={credentials} onClose={() => setCredentials(null)} />
    </>
  );
}

// ───────────────────────────── Activity logs ─────────────────────────────

export function ActivityLogs() {
  const { tt } = useUi();
  const { actionLabel, describe, actionTypes } = useActivityText();
  const [filters, setFilters] = useState({ admin: '', actionType: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const params = { ...filters, to: filters.to ? `${filters.to}T23:59:59` : '', page, limit: 25 };
  const { data, loading, error, reload } = useFetch('/admins/activity', params);
  const set = (key) => (value) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1); };
  const entity = { PRODUCT: tt('Mahsulot', 'Товар'), ORDER: tt('Buyurtma', 'Заказ'), CATEGORY: tt('Kategoriya', 'Категория'), USER: tt('Hisob', 'Аккаунт'), SETTINGS: tt('Sozlamalar', 'Настройки') };

  return (
    <>
      <PageHeader title={tt('Adminlar faoliyati', 'Журнал действий')} subtitle={data ? tt(`${formatNumber(data.total)} ta yozuv`, `Записей: ${formatNumber(data.total)}`) : ''} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select value={filters.admin} onChange={set('admin')} label={tt('Xodim', 'Сотрудник')}>
          <option value="">{tt('Barcha xodimlar', 'Все сотрудники')}</option>
          {data?.staff.map((s) => <option key={s._id} value={s._id}>{s.fullName} ({s.role === 'SUPER_ADMIN' ? tt('super admin', 'супер-админ') : tt('admin', 'админ')})</option>)}
        </Select>
        <Select value={filters.actionType} onChange={set('actionType')} label={tt('Amal turi', 'Тип действия')}>
          <option value="">{tt('Barcha amallar', 'Все действия')}</option>
          {actionTypes.map((t) => <option key={t} value={t}>{actionLabel(t)}</option>)}
        </Select>
        <input type="date" className="input min-w-0 flex-1 basis-[calc(50%-0.25rem)] !py-2 sm:!w-auto sm:flex-none sm:basis-auto" value={filters.from} onChange={(e) => set('from')(e.target.value)} aria-label={tt('Boshlanish sanasi', 'Дата с')} />
        <input type="date" className="input min-w-0 flex-1 basis-[calc(50%-0.25rem)] !py-2 sm:!w-auto sm:flex-none sm:basis-auto" value={filters.to} onChange={(e) => set('to')(e.target.value)} aria-label={tt('Tugash sanasi', 'Дата по')} />
      </div>
      {error && <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />}
      <Panel className="!p-0">
        {loading && !data ? <PageLoader /> : (
          <>
          <ul className="divide-y divide-line md:hidden">
            {data?.items.map((x) => (
              <li key={x._id} className="flex gap-3 px-4 py-3">
                <Avatar name={x.admin?.fullName || '?'} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[14px] font-semibold">{x.admin?.fullName || tt("O'chirilgan hisob", 'Удалённый аккаунт')}</span>
                    <span className="shrink-0 text-[11px] text-sub">{formatDateTime(x.createdAt)}</span>
                  </div>
                  <div className="mt-1"><Badge>{actionLabel(x.actionType)}</Badge></div>
                  {describe(x) !== actionLabel(x.actionType) && <p className="mt-1 text-[13px] leading-snug text-ink/80">{describe(x)}</p>}
                  {x.entityType === 'ORDER' && x.entityId && <Link to={`/super/orders/${x.entityId}`} className="mt-1 inline-block text-[12.5px] font-bold text-gold-dark">{x.entityLabel} →</Link>}
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="table-base min-w-[760px]">
              <thead><tr><th>{tt('Sana va vaqt', 'Дата и время')}</th><th>{tt('Admin', 'Админ')}</th><th>{tt('Amal', 'Действие')}</th><th>{tt('Tavsif', 'Описание')}</th><th>{tt("Bog'liq obyekt", 'Объект')}</th></tr></thead>
              <tbody>
                {data?.items.map((x) => (
                  <tr key={x._id}>
                    <td className="whitespace-nowrap text-sub">{formatDateTime(x.createdAt)}</td>
                    <td><div className="font-semibold">{x.admin?.fullName || tt("O'chirilgan hisob", 'Удалённый аккаунт')}</div><div className="text-[11.5px] text-sub">{x.admin ? `${x.admin.username ? `@${x.admin.username} · ` : ''}${x.admin.role === 'SUPER_ADMIN' ? tt('super admin', 'супер-админ') : tt('admin', 'админ')}` : ''}</div></td>
                    <td><Badge>{actionLabel(x.actionType)}</Badge></td>
                    <td>{describe(x)}</td>
                    <td className="whitespace-nowrap">
                      {x.entityType === 'ORDER' && x.entityId ? <Link to={`/super/orders/${x.entityId}`} className="font-bold text-gold-dark hover:underline">{x.entityLabel}</Link> : x.entityId ? <span>{entity[x.entityType] || ''}{x.entityLabel && <div className="max-w-[200px] truncate text-[11.5px] text-sub">{x.entityLabel}</div>}</span> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data?.items.length === 0 && <EmptyState title={tt("Filtrlarga mos yozuv yo'q", 'Записей по фильтрам нет')} />}
          </>
        )}
      </Panel>
      <Pagination page={page} pages={data?.pages} onChange={setPage} />
    </>
  );
}

// ───────────────────────────── System overview ─────────────────────────────

export function SystemOverview() {
  const { tt } = useUi();
  const { data, loading, error, reload } = useFetch('/system');
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />;
  const row = (label, value) => <div className="flex items-center justify-between gap-4 border-b border-line/70 py-2 text-[13.5px] last:border-0"><span className="text-sub">{label}</span><span className="text-right font-semibold">{value}</span></div>;
  const flag = (ok, yes, no) => (ok ? <Badge tone="green">{yes}</Badge> : <Badge tone="amber">{no}</Badge>);
  const on = tt('Sozlangan', 'Настроено');
  const off = tt('Sozlanmagan', 'Не настроено');
  const u = data.counts.users;
  const hours = Math.floor(data.server.uptimeSeconds / 3600);
  return (
    <>
      <PageHeader title={tt('Tizim holati', 'Состояние системы')} subtitle={tt("Faqat ko'rish uchun. Sozlamalar serverdagi muhit o'zgaruvchilari orqali o'zgartiriladi.", 'Только просмотр. Настройки меняются через переменные окружения на сервере.')} />
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title={tt('Ilova', 'Приложение')}>
          {row(tt('Muhit', 'Окружение'), data.app.environment)}
          {row(tt('Backend versiyasi', 'Версия backend'), data.app.version)}
          {row('Node.js', data.app.nodeVersion)}
          {row(tt('Server vaqti', 'Время сервера'), formatDateTime(data.server.time))}
          {row(tt('Ishlash vaqti', 'Время работы'), `${hours} ${tt('soat', 'ч')} ${Math.floor((data.server.uptimeSeconds % 3600) / 60)} ${tt('daq', 'мин')}`)}
          {row(tt('Hisobot vaqt zonasi', 'Часовой пояс отчётов'), data.server.timezone)}
        </Panel>
        <Panel title={tt('Demo rejim', 'Демо-режим')}>
          {row(tt('Demo rejim', 'Демо-режим'), flag(data.demo.demoMode, tt('Yoqilgan', 'Включён'), tt("O'chirilgan", 'Выключен')))}
          {row(tt('Mijozlar uchun demo kirish', 'Демо-вход для клиентов'), flag(!data.demo.demoAuthEnabled, tt("O'chirilgan", 'Выключен'), tt('Yoqilgan (faqat test)', 'Включён (только тест)')))}
          {row(tt("Demo ma'lumotlar yaratilgan", 'Демо-данные созданы'), data.demo.seededAt ? formatDateTime(data.demo.seededAt) : '—')}
          {row(tt("To'lov tizimi", 'Платёжная система'), tt('Ulanmagan (demo)', 'Не подключена (демо)'))}
          <p className="mt-3 text-xs text-sub">{tt("Demo ma'lumotlarni qayta yaratish: backend papkasida", 'Пересоздать демо-данные: в папке backend')} <code className="rounded bg-muted px-1">npm run seed:reset</code></p>
        </Panel>
        <Panel title={tt("Ma'lumotlar bazasi", 'База данных')}>
          {row(tt('Holat', 'Статус'), flag(data.database.status === 'connected', tt('Ulangan', 'Подключена'), data.database.status))}
          {row(tt('Baza nomi', 'Имя базы'), data.database.name)}
          {row(tt('Turi', 'Тип'), data.database.mode.startsWith('External') ? tt('Tashqi MongoDB', 'Внешняя MongoDB') : tt('Lokal test bazasi', 'Локальная тестовая база'))}
        </Panel>
        <Panel title="Telegram">
          {row(tt('Bot tokeni', 'Токен бота'), flag(data.telegram.botConfigured, on, off))}
          {row(tt('Mini App manzili (https)', 'Адрес Mini App (https)'), flag(data.telegram.webAppUrlConfigured, on, off))}
          {row(tt('Buyurtma xabarnomalari', 'Уведомления о заказах'), flag(data.telegram.orderNotificationsConfigured, tt('Yoqilgan', 'Включены'), tt("O'chirilgan", 'Выключены')))}
          {row(tt('Telegram imzosini tekshirish', 'Проверка подписи Telegram'), flag(data.telegram.botConfigured, tt('Yoqilgan', 'Включена'), tt("O'chirilgan (demo)", 'Выключена (демо)')))}
        </Panel>
        <Panel title={tt('Xavfsizlik', 'Безопасность')}>
          {row(tt('Parollar saqlanishi', 'Хранение паролей'), 'bcrypt')}
          {row(tt('Seans muddati', 'Срок сессии'), data.security.jwtExpiresIn)}
          {row(tt('JWT kaliti', 'Ключ JWT'), flag(!data.security.usingDefaultJwtSecret, tt('Maxsus', 'Свой'), tt('Standart test kaliti', 'Тестовый по умолчанию')))}
          {row(tt('Rollarni tekshirish', 'Проверка ролей'), tt('Serverda', 'На сервере'))}
        </Panel>
        <Panel title={tt("Ma'lumotlar", 'Данные')}>
          {row(tt('Super adminlar', 'Супер-админы'), u.SUPER_ADMIN?.total || 0)}
          {row(tt('Adminlar (faol / jami)', 'Админы (активные / все)'), `${u.ADMIN?.active || 0} / ${u.ADMIN?.total || 0}`)}
          {row(tt('Mijozlar', 'Клиенты'), u.CUSTOMER?.total || 0)}
          {row(tt('Mahsulotlar (faol / jami)', 'Товары (активные / все)'), `${data.counts.activeProducts} / ${data.counts.products}`)}
          {row(tt('Kategoriyalar', 'Категории'), data.counts.categories)}
          {row(tt('Buyurtmalar', 'Заказы'), data.counts.orders)}
          {row(tt('Oxirgi buyurtma raqami', 'Номер последнего заказа'), data.counts.lastOrderNumber || '—')}
          {row(tt('Faoliyat yozuvlari', 'Записей в журнале'), formatNumber(data.counts.activities))}
        </Panel>
      </div>
    </>
  );
}
