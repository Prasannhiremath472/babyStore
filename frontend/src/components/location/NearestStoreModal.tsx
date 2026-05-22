import { useEffect, useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Navigation2, Phone, Loader2, ShoppingBag, Store, Wifi } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDistance, Coordinates } from '../../hooks/useGeolocation';

const API_BASE =
  typeof window !== 'undefined' && window.location.hostname.includes('mybabystore.net')
    ? 'https://api.mybabystore.net/api/v1'
    : 'http://localhost:4000/api/v1';

const FALLBACK_STORES = [
  { id: 1,  name: 'My Baby — Koramangala',     area: 'Koramangala 5th Block, Bengaluru',          phone: '+91 80 4123 5678', lat: 12.9352, lng: 77.6245 },
  { id: 2,  name: 'My Baby — Indiranagar',     area: 'Indiranagar, Bengaluru',                    phone: '+91 80 4234 6789', lat: 12.9784, lng: 77.6408 },
  { id: 3,  name: 'My Baby — Whitefield',      area: 'Whitefield Main Road, Bengaluru',           phone: '+91 80 4345 7890', lat: 12.9698, lng: 77.7500 },
  { id: 4,  name: 'My Baby — Andheri West',    area: 'Lokhandwala Complex, Andheri West, Mumbai', phone: '+91 22 4345 7890', lat: 19.1362, lng: 72.8296 },
  { id: 5,  name: 'My Baby — Bandra West',     area: 'Hill Road, Bandra West, Mumbai',            phone: '+91 22 4456 8901', lat: 19.0596, lng: 72.8295 },
  { id: 6,  name: 'My Baby — Powai',           area: 'Hiranandani Gardens, Powai, Mumbai',        phone: '+91 22 4567 9012', lat: 19.1176, lng: 72.9060 },
  { id: 7,  name: 'My Baby — Connaught Place', area: 'Inner Circle, Connaught Place, New Delhi',  phone: '+91 11 4567 9012', lat: 28.6315, lng: 77.2167 },
  { id: 8,  name: 'My Baby — Anna Nagar',      area: '2nd Avenue, Anna Nagar, Chennai',           phone: '+91 44 4678 0123', lat: 13.0850, lng: 80.2101 },
  { id: 9,  name: 'My Baby — Sangli',          area: 'Vishrambag, Near Ganesh Chowk, Sangli',     phone: '+91 233 123 4567', lat: 16.8524, lng: 74.5815 },
];

// ── Storage keys ──────────────────────────────────────────────────────────────
const MODE_KEY    = 'mybaby_shopping_mode';       // 'online' | 'offline'
const ASKED_KEY   = 'mybaby_mode_asked';          // timestamp when we last asked
const LOC_KEY     = 'mybaby_location_asked';      // 'granted' | 'denied'
const ASK_COOLDOWN = 24 * 60 * 60 * 1000;        // re-ask after 24h

interface Store { id: number; name: string; area: string; phone: string; lat: number; lng: number; distance_km?: number; }
interface NearestStore extends Store { distanceKm: number; }

export type ShoppingMode = 'online' | 'offline' | null;

// ── Singleton event bus for toggle changes ────────────────────────────────────
export function setShoppingMode(mode: 'online' | 'offline') {
  localStorage.setItem(MODE_KEY, mode);
  localStorage.setItem(ASKED_KEY, String(Date.now()));
  window.dispatchEvent(new CustomEvent('mybaby-mode-change', { detail: { mode } }));
}
export function getShoppingMode(): ShoppingMode {
  return (localStorage.getItem(MODE_KEY) as ShoppingMode) || null;
}

function findNearestLocal(stores: Store[], coords: Coordinates): NearestStore {
  let nearest = stores[0];
  let minDist = Infinity;
  for (const s of stores) {
    const d = getDistance(coords, { lat: Number(s.lat), lng: Number(s.lng) });
    if (d < minDist) { minDist = d; nearest = s; }
  }
  return { ...nearest, distanceKm: minDist };
}

export default function NearestStoreModal() {
  type Step = 'ask-mode' | 'ask-location' | 'show-store' | 'denied' | 'done';

  const [step, setStep]         = useState<Step>('done');
  const [nearest, setNearest]   = useState<NearestStore | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const resolvedRef = useRef(false);

  // ── resolve nearest store from coords ────────────────────────────────────
  const resolveNearest = useCallback(async (c: Coordinates) => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    try {
      const res = await fetch(`${API_BASE}/stores/nearest?lat=${c.lat}&lng=${c.lng}`);
      const json = await res.json();
      if (json.success && json.data?.length) {
        const s = json.data[0];
        setNearest({
          ...s,
          lat: Number(s.lat), lng: Number(s.lng),
          distanceKm: Number(s.distance_km ?? getDistance(c, { lat: Number(s.lat), lng: Number(s.lng) })),
        });
        setStep('show-store');
        return;
      }
    } catch { /* fall through */ }
    try {
      const res2 = await fetch(`${API_BASE}/stores`);
      const json2 = await res2.json();
      if (json2.success && json2.data?.length) {
        setNearest(findNearestLocal(json2.data, c));
        setStep('show-store');
        return;
      }
    } catch { /* fall through */ }
    setNearest(findNearestLocal(FALLBACK_STORES, c));
    setStep('show-store');
  }, []);

  // ── Geolocation request ───────────────────────────────────────────────────
  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) { setStep('denied'); return; }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        localStorage.setItem(LOC_KEY, 'granted');
        const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        await resolveNearest(c);
        setLocLoading(false);
      },
      () => {
        localStorage.setItem(LOC_KEY, 'denied');
        setStep('denied');
        setLocLoading(false);
      },
      { timeout: 10000 }
    );
  }, [resolveNearest]);

  // ── Decide on mount whether to show the modal ─────────────────────────────
  useEffect(() => {
    const lastAsked = parseInt(localStorage.getItem(ASKED_KEY) || '0', 10);
    const mode      = localStorage.getItem(MODE_KEY) as ShoppingMode;

    // Already asked recently — skip
    if (Date.now() - lastAsked < ASK_COOLDOWN) return;

    // Show after 5 seconds
    const t = setTimeout(() => {
      if (mode === 'offline') {
        // Was offline last time — jump straight to location / store step
        const locPerm = localStorage.getItem(LOC_KEY);
        if (locPerm === 'granted' && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
              await resolveNearest(c);
            },
            () => setStep('ask-location'),
            { timeout: 8000, maximumAge: 300000 }
          );
        } else {
          setStep('ask-location');
        }
      } else {
        setStep('ask-mode');
      }
    }, 5000);

    return () => clearTimeout(t);
  }, [resolveNearest]);

  // ── Listen for external mode changes (from toggle) ────────────────────────
  useEffect(() => {
    const handler = (e: Event) => {
      const mode = (e as CustomEvent).detail?.mode as ShoppingMode;
      if (mode === 'offline') {
        resolvedRef.current = false;
        requestLocation();
      }
    };
    window.addEventListener('mybaby-mode-change', handler);
    return () => window.removeEventListener('mybaby-mode-change', handler);
  }, [requestLocation]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const chooseOnline = () => {
    setShoppingMode('online');
    setStep('done');
  };

  const chooseOffline = () => {
    setShoppingMode('offline');
    const locPerm = localStorage.getItem(LOC_KEY);
    if (locPerm === 'granted' && navigator.geolocation) {
      setLocLoading(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          await resolveNearest(c);
          setLocLoading(false);
        },
        () => { setLocLoading(false); setStep('ask-location'); },
        { timeout: 10000, maximumAge: 300000 }
      );
    } else {
      setStep('ask-location');
    }
  };

  const handleClose = () => {
    localStorage.setItem(ASKED_KEY, String(Date.now()));
    setStep('done');
  };

  if (step === 'done') return null;

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        className="fixed inset-0 z-[200] bg-black/30 backdrop-blur-[2px]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={handleClose}
      />

      {/* Card */}
      <motion.div
        className="fixed inset-0 z-[201] flex items-center justify-center px-4"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{    opacity: 0, scale: 0.95 }}
        transition={{ type: 'spring', damping: 22, stiffness: 280 }}
        onClick={e => e.stopPropagation()}
      >
      <div className="w-full max-w-md">
        <div className="relative overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/8">
          {/* Gradient top strip */}
          <div className="h-1.5 w-full bg-gradient-to-r from-violet-600 via-sky-500 to-orange-400" />

          {/* Close */}
          <button
            onClick={handleClose}
            className="absolute right-3 top-3 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors z-10"
          >
            <X size={15} />
          </button>

          <div className="p-5">

            {/* ── STEP 1: Ask online or offline ─────────────────────────────── */}
            {step === 'ask-mode' && (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-100 to-purple-100 flex items-center justify-center text-2xl shrink-0">
                    🛍️
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">How would you like to shop today?</p>
                    <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                      Choose your shopping experience for a more personalized visit.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-2">
                  {/* Online */}
                  <button
                    onClick={chooseOnline}
                    className="group flex flex-col items-center gap-2.5 p-4 rounded-2xl border-2 border-sky-200 bg-sky-50 hover:bg-sky-100 hover:border-sky-400 transition-all active:scale-95"
                  >
                    <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center shadow-sm group-hover:shadow-md transition-shadow">
                      <Wifi className="w-6 h-6 text-sky-500" />
                    </div>
                    <div className="text-center">
                      <div className="font-bold text-sm text-gray-800">Shop Online</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">Browse &amp; order on website</div>
                    </div>
                  </button>

                  {/* Offline */}
                  <button
                    onClick={chooseOffline}
                    className="group flex flex-col items-center gap-2.5 p-4 rounded-2xl border-2 border-purple-200 bg-purple-50 hover:bg-purple-100 hover:border-purple-400 transition-all active:scale-95"
                  >
                    <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center shadow-sm group-hover:shadow-md transition-shadow">
                      <Store className="w-6 h-6 text-purple-500" />
                    </div>
                    <div className="text-center">
                      <div className="font-bold text-sm text-gray-800">Visit Store</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">Find a store near you</div>
                    </div>
                  </button>
                </div>

                <p className="text-center text-[10px] text-gray-400 mt-3">
                  You can change this anytime using the toggle in the top-right corner.
                </p>
              </div>
            )}

            {/* ── STEP 2: Ask location permission (for offline) ─────────────── */}
            {(step === 'ask-location' || locLoading) && (
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-2xl">
                  📍
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-gray-900">Find nearest My Baby store</p>
                  <p className="mt-1 text-xs text-gray-500 leading-relaxed">
                    Allow location access to see the closest store with directions.
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    {locLoading ? (
                      <button disabled className="flex items-center gap-2 rounded-xl bg-purple-500 px-4 py-2 text-xs font-bold text-white opacity-75">
                        <Loader2 size={13} className="animate-spin" /> Locating…
                      </button>
                    ) : (
                      <button
                        onClick={requestLocation}
                        className="flex items-center gap-2 rounded-xl bg-purple-500 px-4 py-2 text-xs font-bold text-white hover:bg-purple-600 active:scale-95 transition-all"
                      >
                        <Navigation2 size={13} /> Allow Location
                      </button>
                    )}
                    <Link to="/store-locator" onClick={handleClose}
                      className="rounded-xl border border-gray-200 px-4 py-2 text-xs font-medium text-gray-500 hover:bg-gray-50 transition-colors">
                      Browse All Stores
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 3: Nearest store found ───────────────────────────────── */}
            {step === 'show-store' && nearest && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 flex items-center justify-center text-lg shrink-0">🏪</div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-purple-500">Nearest My Baby Store</p>
                    <p className="text-[10px] text-gray-400">Based on your location</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl bg-gradient-to-br from-purple-50 to-indigo-50 p-3.5 border border-purple-100">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-xl">
                    🛍️
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-bold text-gray-900">{nearest.name}</p>
                    <p className="truncate text-xs text-gray-500 mt-0.5">{nearest.area}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      <span className="font-bold text-purple-600">
                        {nearest.distanceKm < 1
                          ? `${(nearest.distanceKm * 1000).toFixed(0)} m away`
                          : `${nearest.distanceKm.toFixed(1)} km away`}
                      </span>
                      <span className="text-gray-300">·</span>
                      <span className="text-gray-500">{nearest.phone}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <Link
                    to={`/store-locator?store=${nearest.id}`}
                    onClick={handleClose}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-purple-500 py-2.5 text-xs font-bold text-white hover:bg-purple-600 active:scale-95 transition-all"
                  >
                    <Navigation2 size={13} /> Get Directions
                  </Link>
                  <a
                    href={`tel:${nearest.phone}`}
                    className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    <Phone size={13} /> Call
                  </a>
                  <button
                    onClick={() => { setShoppingMode('online'); handleClose(); }}
                    className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    <ShoppingBag size={13} /> Shop Online
                  </button>
                </div>
              </div>
            )}

            {/* ── STEP 4: Location denied ───────────────────────────────────── */}
            {step === 'denied' && (
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-2xl">
                  📍
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-900">Location access denied</p>
                  <p className="mt-1 text-xs text-gray-500 leading-relaxed">
                    Enable location in your browser settings, or{' '}
                    <Link to="/store-locator" className="text-purple-600 underline font-medium" onClick={handleClose}>
                      browse all stores →
                    </Link>
                  </p>
                  <button
                    onClick={handleClose}
                    className="mt-3 rounded-xl border border-gray-200 px-4 py-2 text-xs font-medium text-gray-500 hover:bg-gray-50 transition-colors"
                  >
                    Continue Shopping Online
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
      </motion.div>
    </AnimatePresence>
  );
}
