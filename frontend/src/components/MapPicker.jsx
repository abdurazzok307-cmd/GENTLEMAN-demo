import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, ExternalLink, Loader2, MapPin, Search } from 'lucide-react';
import { cx } from '../utils/format';

/*
 * Delivery location on a map.
 * Map data: OpenStreetMap (free, no API key). Address lookup: OpenStreetMap Nominatim —
 * its usage policy allows light use (about 1 request per second), which fits checkout.
 */
const TASHKENT = { lat: 41.3111, lng: 69.2797 };
const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';
const NOMINATIM = 'https://nominatim.openstreetmap.org';

const pinIcon = L.divIcon({
  className: '',
  iconSize: [36, 46],
  iconAnchor: [18, 44],
  html: `<svg width="36" height="46" viewBox="0 0 36 46" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 4px 6px rgba(0,0,0,.35))">
    <path d="M18 1C9 1 2 8 2 17c0 12 16 27 16 27s16-15 16-27C34 8 27 1 18 1z" fill="#16233B" stroke="#CBA054" stroke-width="2"/>
    <circle cx="18" cy="17" r="6" fill="#CBA054"/></svg>`,
});

const shortAddress = (data) => {
  const a = data?.address || {};
  const parts = [a.city || a.town || a.village || a.state, a.suburb || a.city_district || a.county, a.road || a.neighbourhood, a.house_number].filter(Boolean);
  return parts.length ? [...new Set(parts)].join(', ') : data?.display_name || '';
};

export const mapLinks = ({ lat, lng }) => ({
  google: `https://www.google.com/maps?q=${lat},${lng}`,
  yandex: `https://yandex.uz/maps/?pt=${lng},${lat}&z=17&l=map`,
});

function useLeaflet(ref, { center, zoom, interactive }) {
  const map = useRef(null);
  useEffect(() => {
    if (!ref.current || map.current) return undefined;
    map.current = L.map(ref.current, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: false,
      doubleClickZoom: interactive,
      touchZoom: interactive,
      keyboard: interactive,
      attributionControl: true,
    });
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map.current);
    // The map often mounts inside animating containers — recalculate its size once visible.
    const timer = setTimeout(() => map.current?.invalidateSize(), 350);
    return () => {
      clearTimeout(timer);
      map.current?.remove();
      map.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return map;
}

/**
 * value: { lat, lng } | null
 * onChange(point), onAddress(text) — the address text is a suggestion the customer can edit.
 */
export function MapPicker({ value, onChange, onAddress, t, lang = 'uz', height = 280 }) {
  const box = useRef(null);
  const marker = useRef(null);
  const map = useLeaflet(box, { center: value || TASHKENT, zoom: value ? 16 : 12, interactive: true });
  const [locating, setLocating] = useState(false);
  const [lookup, setLookup] = useState(false);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const geocodeTimer = useRef(null);
  const handlers = useRef({ onChange, onAddress });
  handlers.current = { onChange, onAddress };

  const reverse = (point) => {
    clearTimeout(geocodeTimer.current);
    geocodeTimer.current = setTimeout(async () => {
      setLookup(true);
      try {
        const res = await fetch(`${NOMINATIM}/reverse?format=jsonv2&lat=${point.lat}&lon=${point.lng}&zoom=18&addressdetails=1&accept-language=${lang}`);
        const data = await res.json();
        const text = shortAddress(data);
        if (text) handlers.current.onAddress?.(text);
      } catch (_) {
        /* address lookup is only a convenience */
      } finally {
        setLookup(false);
      }
    }, 700);
  };

  const place = (point, { pan = true, geocode = true } = {}) => {
    const m = map.current;
    if (!m) return;
    if (!marker.current) {
      marker.current = L.marker([point.lat, point.lng], { icon: pinIcon, draggable: true }).addTo(m);
      marker.current.on('dragend', () => {
        const p = marker.current.getLatLng();
        const next = { lat: p.lat, lng: p.lng };
        handlers.current.onChange?.(next);
        reverse(next);
      });
    } else marker.current.setLatLng([point.lat, point.lng]);
    if (pan) m.setView([point.lat, point.lng], Math.max(m.getZoom(), 16), { animate: true });
    handlers.current.onChange?.(point);
    if (geocode) reverse(point);
  };

  useEffect(() => {
    const m = map.current;
    if (!m) return undefined;
    if (value) place(value, { pan: false, geocode: false });
    const onClick = (e) => place({ lat: e.latlng.lat, lng: e.latlng.lng }, { pan: false });
    m.on('click', onClick);
    return () => m.off('click', onClick);
  }, [map.current]); // eslint-disable-line react-hooks/exhaustive-deps

  const locate = () => {
    setMessage('');
    if (!navigator.geolocation) return setMessage(t('map.noGeo'));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        place({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        setMessage(t('map.geoDenied'));
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
    return undefined;
  };

  // Not a <form>: the picker lives inside the checkout form, and Enter here must never submit the order.
  const search = async () => {
    if (!query.trim()) return;
    setMessage('');
    setLookup(true);
    try {
      const res = await fetch(`${NOMINATIM}/search?format=jsonv2&limit=1&countrycodes=uz&accept-language=${lang}&q=${encodeURIComponent(query.trim())}`);
      const [hit] = await res.json();
      if (hit) place({ lat: Number(hit.lat), lng: Number(hit.lon) });
      else setMessage(t('map.notFound'));
    } catch (_) {
      setMessage(t('map.error'));
    } finally {
      setLookup(false);
    }
  };

  return (
    <div>
      <div className="mb-2 flex gap-2">
        <div role="search" className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-3 transition focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
          <MapPin size={16} className="shrink-0 text-sub" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('map.search')} className="h-10 w-full min-w-0 bg-transparent outline-none placeholder:text-sub/70" enterKeyHint="search"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                search();
              }
            }}
          />
          <button type="button" onClick={search} aria-label={t('map.search')} className="shrink-0 rounded-md px-1 text-sub transition hover:text-ink">
            <Search size={15} />
          </button>
        </div>
        <button type="button" onClick={locate} disabled={locating} className="btn-outline btn-sm shrink-0 !min-h-[42px]" title={t('map.locate')}>
          {locating ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={16} />}
          <span className="hidden sm:inline">{t('map.locate')}</span>
        </button>
      </div>
      <div className="relative overflow-hidden rounded-lg border border-line">
        <div ref={box} style={{ height }} className="z-0 w-full bg-muted" />
        {!value && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center px-3">
            <span className="animate-drop-in rounded-full bg-[#15171C]/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">{t('map.hint')}</span>
          </div>
        )}
        {lookup && (
          <span className="absolute bottom-7 right-2 z-[500] flex items-center gap-1.5 rounded-full bg-surface/95 px-2.5 py-1 text-[11px] font-semibold text-sub shadow-card">
            <Loader2 size={12} className="animate-spin" /> {t('map.lookup')}
          </span>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        {value ? (
          <span className="inline-flex items-center gap-1 font-semibold text-ok">
            <MapPin size={13} /> {t('map.selected')} ({value.lat.toFixed(5)}, {value.lng.toFixed(5)})
          </span>
        ) : (
          <span className="text-sub">{t('map.optional')}</span>
        )}
        {message && <span className="font-medium text-danger">{message}</span>}
      </div>
    </div>
  );
}

/** Read-only map with a pin and links to Google / Yandex Maps (admin order page). */
export function MapView({ point, height = 200, labels = {} }) {
  const box = useRef(null);
  const map = useLeaflet(box, { center: point, zoom: 16, interactive: false });
  useEffect(() => {
    if (map.current) L.marker([point.lat, point.lng], { icon: pinIcon }).addTo(map.current);
  }, [map.current]); // eslint-disable-line react-hooks/exhaustive-deps
  const links = mapLinks(point);
  return (
    <div>
      <div ref={box} style={{ height }} className="z-0 w-full overflow-hidden rounded-lg border border-line bg-muted" />
      <div className="mt-2 flex flex-wrap gap-2">
        <a href={links.google} target="_blank" rel="noreferrer noopener" className={cx('btn-outline btn-sm')}>
          <ExternalLink size={14} /> {labels.google || 'Google Maps'}
        </a>
        <a href={links.yandex} target="_blank" rel="noreferrer noopener" className="btn-outline btn-sm">
          <ExternalLink size={14} /> {labels.yandex || 'Yandex Maps'}
        </a>
      </div>
    </div>
  );
}
