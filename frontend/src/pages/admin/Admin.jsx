// Pages available to the ordinary ADMIN only (daily store management). Texts: Uzbek / Russian.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Boxes, ChevronDown, ImagePlus, Package, Pencil, Plus, ShoppingBag, Trash2, Wallet, X } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useUi } from '../../context/UiContext';
import { useDebounced, useFetch } from '../../hooks/useFetch';
import { PageHeader, Panel, StatCard } from '../../layouts/DashboardLayout';
import { Badge, EmptyState, ErrorBox, Field, Modal, PageLoader, StatusBadge, Toggle } from '../../components/ui';
import { OrderCards, SearchInput, Select } from './Shared';
import { cx, formatDateTime, formatPrice, imageUrl } from '../../utils/format';

// ───────────────────────────── Dashboard ─────────────────────────────

export function AdminDashboard() {
  const { tt, statusLabel } = useUi();
  const { data, loading, error, reload } = useFetch('/admin/dashboard');
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />;
  return (
    <>
      <PageHeader title={tt('Boshqaruv paneli', 'Панель управления')} subtitle={tt('Bugungi ishlar va ombor ogohlantirishlari', 'Задачи на сегодня и предупреждения склада')} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={tt('Yangi buyurtmalar', 'Новые заказы')} value={data.newOrders} hint={tt('tasdiqlash kutilmoqda', 'ждут подтверждения')} icon={ShoppingBag} />
        <StatCard delay={70} label={tt('Bugungi buyurtmalar', 'Заказы сегодня')} value={data.todayOrders} hint={formatPrice(data.todayRevenue)} icon={Wallet} />
        <StatCard delay={140} label={tt('Faol mahsulotlar', 'Активные товары')} value={`${data.activeProducts} / ${data.totalProducts}`} hint={tt(`${data.inProgressOrders} ta buyurtma jarayonda`, `В работе заказов: ${data.inProgressOrders}`)} icon={Package} />
        <StatCard delay={210} label={tt('Kam qolgan', 'Мало на складе')} value={data.lowStock} hint={tt(`${data.outOfStock} tasi tugagan`, `Закончилось: ${data.outOfStock}`)} icon={AlertTriangle} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Panel title={tt("So'nggi buyurtmalar", 'Последние заказы')} action={<Link to="/admin/orders" className="text-[13px] font-bold text-gold-dark">{tt('Barchasi', 'Все')} →</Link>}>
          <OrderCards orders={data.recentOrders} base="/admin" statusLabel={statusLabel} tt={tt} inset />
          <div className="hidden overflow-x-auto md:block">
            <table className="table-base min-w-[480px]">
              <thead><tr><th>{tt('Buyurtma', 'Заказ')}</th><th>{tt('Mijoz', 'Клиент')}</th><th>{tt('Summa', 'Сумма')}</th><th>{tt('Holat', 'Статус')}</th></tr></thead>
              <tbody>
                {data.recentOrders.map((o) => (
                  <tr key={o._id}>
                    <td><Link to={`/admin/orders/${o._id}`} className="font-bold hover:text-gold-dark">{o.orderNumber}</Link><div className="text-xs text-sub">{formatDateTime(o.createdAt)}</div></td>
                    <td>{o.customerInfo.name}</td>
                    <td className="whitespace-nowrap font-semibold">{formatPrice(o.total)}</td>
                    <td><StatusBadge status={o.status} label={statusLabel(o.status)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title={tt(`Kam qolgan mahsulotlar (≤ ${data.lowStockThreshold} dona)`, `Мало на складе (≤ ${data.lowStockThreshold} шт.)`)} action={<Link to="/admin/inventory" className="text-[13px] font-bold text-gold-dark">{tt('Ombor', 'Склад')} →</Link>}>
          {data.lowStockProducts.length === 0 ? <p className="py-6 text-center text-sm text-sub">{tt('Barcha mahsulotlar yetarli.', 'Всех товаров достаточно.')}</p> : (
            <ul className="divide-y divide-line">
              {data.lowStockProducts.map((p) => (
                <li key={p._id} className="flex items-center gap-3 py-2.5 text-sm">
                  <img src={imageUrl(p.images[0])} alt="" className="h-11 w-8 rounded-md bg-photo object-cover" />
                  <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                  {p.totalStock === 0 ? <Badge tone="red">{tt('Tugagan', 'Нет')}</Badge> : <Badge tone="amber">{p.totalStock} {tt('dona', 'шт.')}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

// ───────────────────────────── Image upload ─────────────────────────────

async function uploadFiles(files) {
  const body = new FormData();
  [...files].forEach((f) => body.append('images', f));
  const { data } = await api.post('/uploads', body);
  return data.urls;
}

function ImageUploader({ images, onChange, max = 8, single = false }) {
  const input = useRef(null);
  const { tt, toast } = useUi();
  const [busy, setBusy] = useState(false);

  const pick = async (e) => {
    const files = [...e.target.files].slice(0, max - (single ? 0 : images.length));
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    try {
      const urls = await uploadFiles(files);
      onChange(single ? urls.slice(0, 1) : [...images, ...urls]);
    } catch (err) {
      toast(errorMessage(err, tt("Rasmni yuklab bo'lmadi", 'Не удалось загрузить изображение')), 'error');
    } finally {
      setBusy(false);
    }
  };
  const move = (index, step) => {
    const next = [...images];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  };

  return (
    <div className="flex flex-wrap gap-3">
      {images.map((img, i) => (
        <div key={img} className="relative w-[92px] animate-pop-in">
          <img src={imageUrl(img)} alt="" className={cx('w-full rounded-lg border border-line bg-photo', single ? 'aspect-square object-contain p-1' : 'aspect-[3/4] object-cover')} />
          <button type="button" aria-label={tt("Rasmni o'chirish", 'Удалить изображение')} onClick={() => onChange(images.filter((x) => x !== img))} className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-danger text-white shadow-card transition hover:scale-110"><X size={14} /></button>
          {!single && (
            <div className="mt-1 flex items-center justify-between text-[11px] text-sub">
              <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="px-1 disabled:opacity-30">←</button>
              <span>{i === 0 ? tt('Asosiy', 'Главное') : i + 1}</span>
              <button type="button" disabled={i === images.length - 1} onClick={() => move(i, 1)} className="px-1 disabled:opacity-30">→</button>
            </div>
          )}
        </div>
      ))}
      {(single ? images.length === 0 : images.length < max) && (
        <button type="button" onClick={() => input.current.click()} disabled={busy} className={cx('grid w-[92px] place-items-center rounded-lg border-2 border-dashed border-line text-sub transition hover:border-gold hover:text-gold-dark', single ? 'aspect-square' : 'aspect-[3/4]')}>
          <span className="flex flex-col items-center gap-1 text-[11px] font-semibold"><ImagePlus size={22} />{busy ? tt('Yuklanmoqda…', 'Загрузка…') : tt('Yuklash', 'Загрузить')}</span>
        </button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple={!single} hidden onChange={pick} />
    </div>
  );
}

// ───────────────────────────── Product form ─────────────────────────────

const emptyProduct = { name: '', description: '', category: '', price: '', oldPrice: '', images: [], sizes: ['S', 'M', 'L', 'XL'], colors: [{ name: 'Qora', hex: '#1F1F1F' }], stock: {}, isFeatured: false, isActive: true };
const vKey = (size, color) => `${size}|${color}`;

export function ProductForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { tt, toast } = useUi();
  const categories = useFetch('/admin/categories');
  const [form, setForm] = useState(emptyProduct);
  const [loading, setLoading] = useState(editing);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sizeInput, setSizeInput] = useState('');

  const presets = [
    [tt('Kiyim', 'Одежда'), ['S', 'M', 'L', 'XL', 'XXL']],
    [tt('Shim', 'Брюки'), ['30', '32', '34', '36', '38']],
    [tt('Poyabzal', 'Обувь'), ['40', '41', '42', '43', '44', '45']],
    [tt("Yagona o'lcham", 'Один размер'), ['Standart']],
  ];

  useEffect(() => {
    if (!editing) {
      setForm(emptyProduct);
      return;
    }
    setLoading(true);
    api
      .get(`/admin/products/${id}`)
      .then(({ data }) => {
        const p = data.product;
        setForm({
          name: p.name, description: p.description || '', category: p.category?._id || '', price: String(p.price), oldPrice: p.oldPrice ? String(p.oldPrice) : '',
          images: p.images, sizes: p.sizes, colors: p.colors, isFeatured: p.isFeatured, isActive: p.isActive,
          stock: Object.fromEntries(p.variants.map((v) => [vKey(v.size, v.color), v.stock])),
        });
      })
      .catch((e) => setError(errorMessage(e, tt("Mahsulotni yuklab bo'lmadi", 'Не удалось загрузить товар'))))
      .finally(() => setLoading(false));
  }, [id, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const total = useMemo(() => form.sizes.reduce((s, size) => s + form.colors.reduce((x, c) => x + (Number(form.stock[vKey(size, c.name)]) || 0), 0), 0), [form]);
  const discount = Number(form.oldPrice) > Number(form.price) && Number(form.price) > 0 ? Math.round((1 - Number(form.price) / Number(form.oldPrice)) * 100) : 0;

  const addSize = () => {
    const value = sizeInput.trim();
    if (value && !form.sizes.includes(value)) set('sizes')([...form.sizes, value]);
    setSizeInput('');
  };
  const setColor = (index, patch) => set('colors')(form.colors.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const colors = form.colors.filter((c) => c.name.trim());
    if (new Set(colors.map((c) => c.name.trim())).size !== colors.length) return setError(tt("Rang nomlari takrorlanmasligi kerak.", 'Названия цветов не должны повторяться.'));
    if (Number(form.oldPrice) > 0 && Number(form.oldPrice) <= Number(form.price)) return setError(tt("Eski narx joriy narxdan katta bo'lishi kerak (yoki bo'sh qoldiring).", 'Старая цена должна быть больше текущей (или оставьте пустой).'));
    const payload = {
      name: form.name, description: form.description, category: form.category, price: Number(form.price), oldPrice: Number(form.oldPrice) || 0,
      images: form.images, sizes: form.sizes, colors: colors.map((c) => ({ name: c.name.trim(), hex: c.hex })), isFeatured: form.isFeatured, isActive: form.isActive,
      variants: form.sizes.flatMap((size) => colors.map((c) => ({ size, color: c.name.trim(), stock: Number(form.stock[vKey(size, c.name)]) || 0 }))),
    };
    setBusy(true);
    try {
      if (editing) await api.put(`/products/${id}`, payload);
      else await api.post('/products', payload);
      toast(editing ? tt('Mahsulot saqlandi', 'Товар сохранён') : tt('Mahsulot yaratildi', 'Товар создан'));
      navigate('/admin/products');
    } catch (err) {
      setError(errorMessage(err, tt("Saqlab bo'lmadi", 'Не удалось сохранить')));
      setBusy(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    return undefined;
  };

  if (loading) return <PageLoader />;
  return (
    <form onSubmit={submit}>
      <Link to="/admin/products" className="mb-3 inline-flex items-center gap-1 text-[13px] font-bold text-gold-dark"><ArrowLeft size={15} /> {tt('Mahsulotlar', 'Товары')}</Link>
      <PageHeader title={editing ? tt('Mahsulotni tahrirlash', 'Изменить товар') : tt("Mahsulot qo'shish", 'Добавить товар')}>
        <Link to="/admin/products" className="btn-outline">{tt('Bekor qilish', 'Отмена')}</Link>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? tt('Saqlanmoqda…', 'Сохранение…') : editing ? tt('Saqlash', 'Сохранить') : tt('Yaratish', 'Создать')}</button>
      </PageHeader>
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Panel title={tt("Asosiy ma'lumotlar", 'Основное')}>
            <div className="space-y-4">
              <Field label={tt('Mahsulot nomi', 'Название товара')}><input className="input" value={form.name} onChange={(e) => set('name')(e.target.value)} required minLength={2} maxLength={140} placeholder="Oksford ko'ylak «Oxford Classic»" /></Field>
              <Field label={tt('Tavsif', 'Описание')}><textarea className="input min-h-[130px]" value={form.description} onChange={(e) => set('description')(e.target.value)} maxLength={4000} /></Field>
            </div>
          </Panel>

          <Panel title={tt('Rasmlar', 'Изображения')} action={<span className="text-xs text-sub">JPG / PNG / WEBP · 5 MB · max 8</span>}>
            <ImageUploader images={form.images} onChange={set('images')} />
            <p className="mt-3 text-xs text-sub">{tt("Maslahat: rasmlar tartibi ranglar tartibi bilan bir xil bo'lsin — do'konda rang tanlanganda mos rasm ko'rinadi. Faqat mahsulotning o'zi tushgan rasmlardan foydalaning (odamsiz).", 'Совет: порядок фото должен совпадать с порядком цветов — при выборе цвета покажется нужное фото. Используйте фото только товара (без людей).')}</p>
          </Panel>

          <Panel title={tt("O'lchamlar", 'Размеры')}>
            <div className="flex flex-wrap gap-2">
              {form.sizes.map((s) => (
                <span key={s} className="chip animate-pop-in !pr-1.5">{s}<button type="button" aria-label={`− ${s}`} onClick={() => set('sizes')(form.sizes.filter((x) => x !== s))} className="grid h-6 w-6 place-items-center rounded-full hover:bg-muted"><X size={13} /></button></span>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input className="input !w-36" value={sizeInput} onChange={(e) => setSizeInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSize())} placeholder={tt("O'lcham", 'Размер')} maxLength={30} />
              <button type="button" className="btn-outline btn-sm" onClick={addSize}><Plus size={15} /> {tt("Qo'shish", 'Добавить')}</button>
              <span className="text-xs text-sub">{tt('Tayyor:', 'Готовые:')}</span>
              {presets.map(([label, sizes]) => <button key={label} type="button" className="text-xs font-bold text-gold-dark underline" onClick={() => set('sizes')(sizes)}>{label}</button>)}
            </div>
          </Panel>

          <Panel title={tt('Ranglar', 'Цвета')}>
            <div className="space-y-2">
              {form.colors.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="color" value={c.hex} onChange={(e) => setColor(i, { hex: e.target.value })} aria-label={tt('Rang', 'Цвет')} className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-surface p-1" />
                  <input className="input" value={c.name} onChange={(e) => setColor(i, { name: e.target.value })} placeholder={tt('Rang nomi, masalan: Qora', 'Название цвета, например: Qora')} maxLength={40} required />
                  <button type="button" aria-label={tt("Rangni o'chirish", 'Удалить цвет')} disabled={form.colors.length === 1} onClick={() => set('colors')(form.colors.filter((_, x) => x !== i))} className="icon-btn !text-danger hover:!bg-danger-soft disabled:opacity-30"><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
            <button type="button" className="btn-outline btn-sm mt-3" onClick={() => set('colors')([...form.colors, { name: '', hex: '#8E9196' }])}><Plus size={15} /> {tt("Rang qo'shish", 'Добавить цвет')}</button>
          </Panel>

          <Panel title={tt("Qoldiq: o'lcham / rang bo'yicha", 'Остаток по размеру / цвету')} action={<span className="text-[13px] font-bold">{tt('Jami', 'Всего')}: {total} {tt('dona', 'шт.')}</span>}>
            {form.sizes.length === 0 ? <p className="text-sm text-sub">{tt("Kamida bitta o'lcham qo'shing (yagona o'lcham uchun «Standart»).", 'Добавьте хотя бы один размер (для одного размера — «Standart»).')}</p> : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead><tr><th>{tt("O'lcham", 'Размер')}</th>{form.colors.map((c, i) => <th key={i}><span className="inline-flex items-center gap-1.5 normal-case tracking-normal"><span className="h-3 w-3 rounded-full border border-black/15" style={{ background: c.hex }} />{c.name || '—'}</span></th>)}</tr></thead>
                  <tbody>
                    {form.sizes.map((size) => (
                      <tr key={size}>
                        <td className="font-bold">{size}</td>
                        {form.colors.map((c, i) => (
                          <td key={i}><input type="number" min="0" max="100000" inputMode="numeric" className="input !w-20 !px-2 !py-1.5 text-center" value={form.stock[vKey(size, c.name)] ?? ''} placeholder="0" onChange={(e) => set('stock')({ ...form.stock, [vKey(size, c.name)]: e.target.value })} /></td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title={tt('Kategoriya', 'Категория')}>
            <select className="input" value={form.category} onChange={(e) => set('category')(e.target.value)} required>
              <option value="">{tt('Kategoriyani tanlang…', 'Выберите категорию…')}</option>
              {categories.data?.categories.map((c) => <option key={c._id} value={c._id}>{c.name}{c.isActive ? '' : ` (${tt('yashirin', 'скрыта')})`}</option>)}
            </select>
          </Panel>
          <Panel title={tt("Narx (so'm)", 'Цена (сум)')}>
            <div className="space-y-4">
              <Field label={tt('Narx', 'Цена')}><input className="input" type="number" min="1" step="1000" inputMode="numeric" value={form.price} onChange={(e) => set('price')(e.target.value)} required placeholder="329000" /></Field>
              <Field label={tt('Eski narx (chegirmadan oldin)', 'Старая цена (до скидки)')} hint={discount ? tt(`Do'konda ko'rinadigan chegirma: −${discount}%`, `Скидка в магазине: −${discount}%`) : tt("Chegirma bo'lmasa, bo'sh qoldiring.", 'Оставьте пустым, если скидки нет.')}>
                <input className="input" type="number" min="0" step="1000" inputMode="numeric" value={form.oldPrice} onChange={(e) => set('oldPrice')(e.target.value)} placeholder="—" />
              </Field>
              {form.price > 0 && <div className="rounded-lg bg-gold-soft px-3 py-2 text-sm text-gold-dark">{tt("Do'kondagi narx", 'Цена в магазине')}: <b>{formatPrice(form.price)}</b></div>}
            </div>
          </Panel>
          <Panel title={tt("Ko'rinishi", 'Видимость')}>
            <div className="space-y-3">
              <Toggle checked={form.isActive} onChange={set('isActive')} label={tt("Faol (do'konda ko'rinadi)", 'Активен (виден в магазине)')} />
              <Toggle checked={form.isFeatured} onChange={set('isFeatured')} label={tt('Tavsiya etilgan', 'Рекомендуемый')} />
            </div>
          </Panel>
        </div>
      </div>
    </form>
  );
}

// ───────────────────────────── Categories ─────────────────────────────

export function CategoriesPage() {
  const { tt, toast } = useUi();
  const { data, loading, error, reload } = useFetch('/admin/categories');
  const [list, setList] = useState(null);
  const [editing, setEditing] = useState(null); // { _id?, name, image, isActive }
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const categories = list || data?.categories || [];
  useEffect(() => setList(null), [data]);
  const failed = (e, uz, ru) => toast(errorMessage(e, tt(uz, ru)), 'error');

  const move = async (index, step) => {
    const next = [...categories];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setList(next);
    try {
      await api.put('/categories/reorder', { ids: next.map((c) => c._id) });
    } catch (e) {
      failed(e, "Tartibni saqlab bo'lmadi", 'Не удалось сохранить порядок');
      reload();
    }
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name: editing.name, image: editing.image, isActive: editing.isActive };
      if (editing._id) await api.put(`/categories/${editing._id}`, body);
      else await api.post('/categories', body);
      toast(editing._id ? tt('Kategoriya saqlandi', 'Категория сохранена') : tt('Kategoriya yaratildi', 'Категория создана'));
      setEditing(null);
      reload();
    } catch (err) {
      failed(err, "Saqlab bo'lmadi", 'Не удалось сохранить');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    try {
      await api.delete(`/categories/${toDelete._id}`);
      toast(tt("Kategoriya o'chirildi", 'Категория удалена'));
      reload();
    } catch (e) {
      toast(e.response?.status === 409 ? tt("Bu kategoriyada mahsulotlar bor. Avval ularni ko'chiring yoki o'chiring.", 'В категории есть товары. Сначала перенесите или удалите их.') : errorMessage(e), 'error');
    } finally {
      setToDelete(null);
    }
  };

  return (
    <>
      <PageHeader title={tt('Kategoriyalar', 'Категории')} subtitle={tt("Bu yerdagi tartib — do'kondagi tartib", 'Порядок здесь = порядок в магазине')}>
        <button type="button" className="btn-primary" onClick={() => setEditing({ name: '', image: '', isActive: true })}><Plus size={17} /> {tt("Kategoriya qo'shish", 'Добавить категорию')}</button>
      </PageHeader>
      {error && <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />}
      <Panel className="!p-0">
        {loading && !data ? <PageLoader /> : (
          <ul className="divide-y divide-line">
            {categories.map((c, i) => (
              <li key={c._id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
                <div className="flex flex-col">
                  <button type="button" aria-label="↑" disabled={i === 0} onClick={() => move(i, -1)} className="grid h-6 w-7 place-items-center rounded text-sub transition hover:bg-muted hover:text-ink disabled:opacity-25"><ArrowUp size={15} /></button>
                  <button type="button" aria-label="↓" disabled={i === categories.length - 1} onClick={() => move(i, 1)} className="grid h-6 w-7 place-items-center rounded text-sub transition hover:bg-muted hover:text-ink disabled:opacity-25"><ArrowDown size={15} /></button>
                </div>
                <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-photo">{c.image ? <img src={imageUrl(c.image)} alt="" className="h-full w-full object-contain p-1" /> : <Boxes size={18} className="text-sub" />}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{c.name}</div>
                  <div className="text-xs text-sub">{tt(`${c.productCount} ta mahsulot`, `Товаров: ${c.productCount}`)} · /{c.slug}</div>
                </div>
                {c.isActive ? <Badge tone="green">{tt('Faol', 'Активна')}</Badge> : <Badge>{tt('Yashirin', 'Скрыта')}</Badge>}
                <button type="button" title={tt('Tahrirlash', 'Изменить')} onClick={() => setEditing({ _id: c._id, name: c.name, image: c.image, isActive: c.isActive })} className="icon-btn !h-9 !w-9"><Pencil size={16} /></button>
                <button type="button" title={tt("O'chirish", 'Удалить')} onClick={() => setToDelete(c)} className="icon-btn !h-9 !w-9 !text-danger hover:!bg-danger-soft"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?._id ? tt('Kategoriyani tahrirlash', 'Изменить категорию') : tt('Yangi kategoriya', 'Новая категория')}>
        {editing && (
          <form onSubmit={save} className="space-y-4">
            <Field label={tt('Nomi', 'Название')}><input className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required minLength={2} maxLength={60} autoFocus /></Field>
            <div><span className="label">{tt('Rasm', 'Изображение')}</span><ImageUploader single images={editing.image ? [editing.image] : []} onChange={(imgs) => setEditing({ ...editing, image: imgs[0] || '' })} /></div>
            <Toggle checked={editing.isActive} onChange={(v) => setEditing({ ...editing, isActive: v })} label={tt("Do'konda ko'rinadi", 'Видна в магазине')} />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn-outline" onClick={() => setEditing(null)}>{tt('Bekor qilish', 'Отмена')}</button>
              <button type="submit" className="btn-primary" disabled={busy}>{tt('Saqlash', 'Сохранить')}</button>
            </div>
          </form>
        )}
      </Modal>
      <Modal open={Boolean(toDelete)} onClose={() => setToDelete(null)} title={tt("Kategoriya o'chirilsinmi?", 'Удалить категорию?')} footer={<><button type="button" className="btn-outline" onClick={() => setToDelete(null)}>{tt('Bekor qilish', 'Отмена')}</button><button type="button" className="btn-danger" onClick={remove}>{tt("O'chirish", 'Удалить')}</button></>}>
        <p className="text-sm">«{toDelete?.name}»</p>
      </Modal>
    </>
  );
}

// ───────────────────────────── Inventory ─────────────────────────────

function InventoryRow({ product, threshold, onSaved }) {
  const { tt, toast } = useUi();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const dirty = Object.keys(draft).length > 0;

  const save = async () => {
    setBusy(true);
    try {
      const variants = Object.entries(draft).map(([key, stock]) => {
        const [size, color] = key.split('|');
        return { size, color, stock: Number(stock) || 0 };
      });
      await api.patch(`/products/${product._id}/stock`, { variants });
      toast(tt('Qoldiq yangilandi', 'Остаток обновлён'));
      setDraft({});
      onSaved();
    } catch (e) {
      toast(errorMessage(e, tt("Saqlab bo'lmadi", 'Не удалось сохранить')), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="px-4 py-3">
      <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <img src={imageUrl(product.images[0])} alt="" className="h-12 w-9 shrink-0 rounded-md bg-photo object-cover" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold">{product.name}</div>
          <div className="text-xs text-sub">{product.category?.name} · {tt(`sotilgan: ${product.soldCount}`, `продано: ${product.soldCount}`)}{product.isActive ? '' : ` · ${tt('nofaol', 'скрыт')}`}</div>
        </div>
        {product.totalStock === 0 ? <Badge tone="red">{tt('Tugagan', 'Нет')}</Badge> : product.totalStock <= threshold ? <Badge tone="amber">{product.totalStock} · {tt('kam', 'мало')}</Badge> : <Badge tone="green">{product.totalStock} {tt('dona', 'шт.')}</Badge>}
        <ChevronDown size={18} className={cx('shrink-0 text-sub transition-transform duration-300 ease-soft', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-3 animate-drop-in overflow-x-auto rounded-lg bg-muted p-3">
          <table className="text-[13px]">
            <thead><tr><th className="pb-1.5 pr-3 text-left text-xs font-semibold text-sub">{tt("O'lcham", 'Размер')}</th>{product.colors.map((c) => <th key={c.name} className="px-1.5 pb-1.5 text-left text-xs font-semibold text-sub">{c.name}</th>)}</tr></thead>
            <tbody>
              {product.sizes.map((size) => (
                <tr key={size}>
                  <td className="pr-3 font-bold">{size}</td>
                  {product.colors.map((c) => {
                    const key = vKey(size, c.name);
                    const current = product.variants.find((v) => v.size === size && v.color === c.name)?.stock ?? 0;
                    const value = draft[key] ?? current;
                    return (
                      <td key={c.name} className="p-1">
                        <input type="number" min="0" inputMode="numeric" value={value} className={cx('input !w-[68px] !px-2 !py-1.5 text-center', Number(value) === 0 && '!border-danger/40 text-danger')}
                          onChange={(e) => setDraft((d) => { const next = { ...d, [key]: e.target.value }; if (Number(e.target.value) === current && e.target.value !== '') delete next[key]; return next; })} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn-primary btn-sm" disabled={!dirty || busy} onClick={save}>{tt('Saqlash', 'Сохранить')}</button>
            {dirty && <button type="button" className="btn-outline btn-sm" onClick={() => setDraft({})}>{tt('Qaytarish', 'Сбросить')}</button>}
          </div>
        </div>
      )}
    </li>
  );
}

export function InventoryPage() {
  const { tt } = useUi();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const query = useDebounced(q);
  const { data, loading, error, reload } = useFetch('/admin/inventory', { q: query, filter });
  return (
    <>
      <PageHeader title={tt('Ombor', 'Склад')} subtitle={tt("Har bir o'lcham va rang bo'yicha qoldiq", 'Остатки по каждому размеру и цвету')} />
      {data && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label={tt('Mahsulotlar', 'Товары')} value={data.summary.products} />
          <StatCard delay={70} label={tt('Ombordagi jami dona', 'Всего единиц')} value={data.summary.totalUnits} />
          <StatCard delay={140} label={tt(`Kam qolgan (≤ ${data.threshold})`, `Мало (≤ ${data.threshold})`)} value={data.summary.low} />
          <StatCard delay={210} label={tt('Tugagan', 'Нет в наличии')} value={data.summary.out} />
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchInput value={q} onChange={setQ} placeholder={tt("Nomi bo'yicha qidirish…", 'Поиск по названию…')} />
        <Select value={filter} onChange={setFilter} label={tt('Filtr', 'Фильтр')}>
          <option value="">{tt('Barcha mahsulotlar', 'Все товары')}</option>
          <option value="low">{tt('Kam qolgan va tugaganlar', 'Мало и нет в наличии')}</option>
          <option value="out">{tt('Faqat tugaganlar', 'Только закончившиеся')}</option>
        </Select>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} retryLabel={tt('Qayta urinish', 'Повторить')} />}
      <Panel className="!p-0">
        {loading && !data ? <PageLoader /> : data?.items.length === 0 ? <EmptyState title={tt('Mos mahsulot topilmadi', 'Подходящих товаров нет')} /> : (
          <ul className="divide-y divide-line">{data?.items.map((p) => <InventoryRow key={p._id} product={p} threshold={data.threshold} onSaved={reload} />)}</ul>
        )}
      </Panel>
    </>
  );
}

// ───────────────────────────── Store information ─────────────────────────────

export function StoreSettingsPage() {
  const { tt, toast } = useUi();
  const { data, loading, error } = useFetch('/settings');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data) setForm({ ...data.settings, socials: { ...data.settings.socials } });
  }, [data]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { storeName, tagline, phone, address, workingHours, deliveryInfo, socials, lowStockThreshold, stockAlertThreshold } = form;
      await api.put('/admin/settings', { storeName, tagline, phone, address, workingHours, deliveryInfo, socials, lowStockThreshold: Number(lowStockThreshold), stockAlertThreshold: Number(stockAlertThreshold ?? 2) });
      toast(tt("Ma'lumotlar saqlandi", 'Данные сохранены'));
    } catch (err) {
      toast(errorMessage(err, tt("Saqlab bo'lmadi", 'Не удалось сохранить')), 'error');
    } finally {
      setBusy(false);
    }
  };
  if (loading || !form) return error ? <ErrorBox message={error} /> : <PageLoader />;
  const text = (key, label, props = {}) => <Field label={label}><input className="input" value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} /></Field>;
  const social = (key, label) => <Field label={label}><input className="input" type="url" placeholder="https://" value={form.socials[key] || ''} onChange={(e) => setForm({ ...form, socials: { ...form.socials, [key]: e.target.value } })} /></Field>;

  return (
    <>
      <PageHeader title={tt("Do'kon ma'lumotlari", 'Данные магазина')} subtitle={tt("Mijozlarga ko'rinadigan ma'lumotlar", 'Информация, которую видят клиенты')} />
      <form onSubmit={save} className="max-w-3xl space-y-4">
        <Panel title={tt("Asosiy ma'lumotlar", 'Основное')}>
          <div className="grid gap-4 sm:grid-cols-2">
            {text('storeName', tt("Do'kon nomi", 'Название магазина'), { required: true })}
            {text('tagline', tt('Shior', 'Слоган'))}
            {text('phone', tt('Telefon', 'Телефон'))}
            {text('workingHours', tt('Ish vaqti', 'Часы работы'))}
            <div className="sm:col-span-2">{text('address', tt('Manzil', 'Адрес'))}</div>
            <Field label={tt("Yetkazib berish haqida", 'О доставке')} className="sm:col-span-2"><textarea className="input min-h-[80px]" value={form.deliveryInfo || ''} onChange={(e) => setForm({ ...form, deliveryInfo: e.target.value })} maxLength={300} /></Field>
          </div>
        </Panel>
        <Panel title={tt('Ijtimoiy tarmoqlar', 'Соцсети')}>
          <div className="grid gap-4 sm:grid-cols-3">{social('telegram', 'Telegram')}{social('instagram', 'Instagram')}{social('facebook', 'Facebook')}</div>
        </Panel>
        <Panel title={tt('Ombor', 'Склад')}>
          <Field label={tt('«Kam qoldi» chegarasi (dona)', 'Порог «мало на складе» (шт.)')} hint={tt("Qoldig'i shu sondan kam yoki teng mahsulotlar «kam qolgan» deb belgilanadi.", 'Товары с остатком не больше этого числа помечаются как «мало».')}><input className="input !w-40" type="number" min="0" value={form.lowStockThreshold} onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })} /></Field>
          <Field label={tt('Telegram ogohlantirishi (dona)', 'Уведомление в Telegram (шт.)')} hint={tt("Mahsulotning biror o'lcham/rangi shu songacha kamaysa, adminlarga Telegram'da «tugayapti» xabari boradi. 0 — faqat butunlay tugaganda.", 'Когда размер/цвет товара уменьшается до этого числа, админам приходит уведомление в Telegram. 0 — только когда закончился.')}><input className="input !w-40" type="number" min="0" value={form.stockAlertThreshold ?? 2} onChange={(e) => setForm({ ...form, stockAlertThreshold: e.target.value })} /></Field>
        </Panel>
        <button type="submit" className="btn-primary" disabled={busy}>{tt('Saqlash', 'Сохранить')}</button>
      </form>
    </>
  );
}
