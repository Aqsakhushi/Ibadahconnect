

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FaHeart, FaRegHeart, FaChevronLeft, FaChevronRight,
  FaSearch, FaTimes, FaFire, FaShoppingCart, FaCheck,
} from 'react-icons/fa';
import toast from 'react-hot-toast';
import API from '../api';
import { useCart } from '../context/CartContext';
import {
  categoryOf, DONATION_SUBCATEGORY, matchesServiceCategory, searchPackages, subCategoryOf,
} from '../components/netflix/rowsConfig';

// ---------------- CONFIG ----------------
const API_BASE = (import.meta.env && import.meta.env.VITE_API_URL)
  ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '').replace(/\/+$/, '')
  : '';
const MYLIST_KEY = 'ibadah_mylist';

const POPULAR_SEARCHES = ['Iftar', 'Zamzam', 'Orphan', 'Eid', 'Quran'];
const CHIPS = [
  'All', 'Umrah Badal', 'Hajj Badal', 'Water & Iftar', 'Quran & Ibadah',
  'Orphans, Widows & Families', 'Care & Comfort', 'Sadaqah Jariya & Special',
];

const SEASONS = [
  { months: [2, 3], title: 'Ramadan Kareem', line: 'Sponsor an Iftar in Makkah', pkg: 'Donate Iftar in Mecca' },
  { months: [4, 5], title: 'Season of Hajj', line: 'Send your Hajj Badal — proof at every rite', pkg: 'Economy Hajj Badal' },
  { months: [9, 10], title: 'Eid Mubarak', line: 'Send gifts to the orphans of Makkah', pkg: 'Eid Gift Bundle' },
  { months: [], title: 'Sadaqah Jariya', line: 'A reward that never stops', pkg: 'Sadaqah Jariya Bundle' },
];

// ---------------- HELPERS ----------------
function money(n) {
  return 'PKR ' + Number(n || 0).toLocaleString('en-US');
}
function imgSrc(p) {
  if (!p) return '';
  const s = String(p);
  return s.startsWith('/uploads') ? API_BASE + s : s;
}
function readMyList() {
  try { return JSON.parse(localStorage.getItem(MYLIST_KEY)) || []; } catch (e) { return []; }
}
function writeMyList(ids) {
  try { localStorage.setItem(MYLIST_KEY, JSON.stringify(ids)); } catch (e) { /* ignore */ }
}
async function fetchPackages() {
  const { data } = await API.get('/packages/all');
  const list = Array.isArray(data) ? data : (data.packages || []);
  const unique = new Map();
  list.forEach((pkg) => {
    const id = String(pkg._id || pkg.id || '');
    const item = {
      ...pkg,
      _id: id || `${pkg.title || 'service'}-${pkg.category || 'other'}`,
      title: pkg.title || pkg.name || 'Untitled service',
      desc: pkg.desc || pkg.description || pkg.shortDescription || '',
      image: pkg.image || pkg.imageUrl || pkg.thumbnail || pkg.img || '',
      category: pkg.category || pkg.categoryName || pkg.type || 'Service',
    };
    unique.set(item._id, item);
  });
  return [...unique.values()];
}

// ---------------- GLOBAL CSS (scrollbar/clamp/rank) ----------------
function PageStyles() {
  return (
    <style>{`
      .no-scrollbar::-webkit-scrollbar { display: none; }
      .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      .clamp-2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .rank-num { -webkit-text-stroke: 2px #064e3b; paint-order: stroke fill; }
    `}</style>
  );
}

// ---------------- SKELETON ----------------
function SkeletonCard() {
  return (
    <div className="w-[210px] shrink-0 sm:w-[250px]">
      <div className="aspect-video animate-pulse rounded-xl bg-gray-200" />
      <div className="mt-3 h-3.5 w-3/4 animate-pulse rounded bg-gray-200" />
      <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-gray-200" />
    </div>
  );
}
function SkeletonRow() {
  return (
    <section className="py-4">
      <div className="mb-3 h-5 w-48 animate-pulse rounded bg-gray-200" />
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2, 3, 4, 5].map((i) => <SkeletonCard key={i} />)}
      </div>
    </section>
  );
}

// ---------------- SERVICE CARD ----------------
function ServiceCard({ pkg, saved, onToggleSave, onAddToCart, rank, fluid }) {
  const [added, setAdded] = useState(false);
  const serviceId = pkg._id || pkg.id;
  const detailsPath = serviceId ? `/service/${encodeURIComponent(serviceId)}` : '/services';

  const handleAdd = (event) => {
    event.preventDefault();
    event.stopPropagation();
    onAddToCart(pkg);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  };

  return (
    <div
      className={`group relative rounded-xl border border-gray-100 bg-white transition-all duration-300 hover:z-20 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-xl ${
        fluid ? 'w-full' : 'w-[210px] shrink-0 snap-start sm:w-[250px]'
      }`}
    >
      <Link to={detailsPath} className="block focus:outline-none">
        {rank ? (
          <span className="rank-num absolute -left-2 -top-3 z-10 select-none text-5xl font-black text-white">
            {rank}
          </span>
        ) : null}

        <div className="relative aspect-[16/10] overflow-hidden rounded-t-xl bg-gradient-to-br from-emerald-100 to-emerald-200">
          <img
            src={imgSrc(pkg.image)}
            alt={pkg.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />

          {pkg.popular ? (
            <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-emerald-950/90 px-2.5 py-1 text-[10px] font-bold text-white">
              <FaFire className="text-amber-400" /> Popular
            </span>
          ) : null}

          <button
            type="button"
            aria-label={saved ? 'Remove from My List' : 'Save to My List'}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggleSave(pkg); }}
            className={`absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full border text-white backdrop-blur transition ${
              saved ? 'border-rose-300 bg-rose-500' : 'border-white/40 bg-black/40 hover:bg-white hover:text-emerald-800'
            }`}
          >
            {saved ? <FaHeart /> : <FaRegHeart />}
          </button>
        </div>

        <div className="px-3 pt-3">
          <h3 className="clamp-2 min-h-[2.5rem] text-sm font-bold leading-tight text-gray-900">{pkg.title}</h3>
          <p className="mt-1 text-[11px] font-semibold text-emerald-700">
            {categoryOf(pkg) === 'donation' ? subCategoryOf(pkg) : pkg.category}
          </p>
          <p className="mt-1 text-sm font-black text-amber-600">{money(pkg.price)}</p>
          <p className="clamp-2 mt-1 text-xs leading-relaxed text-gray-500">{pkg.desc}</p>
        </div>
      </Link>

      <div className="p-3 pt-3">
        <Link
          to={detailsPath}
          className="mb-2 flex h-9 w-full items-center justify-center rounded-lg border border-emerald-900/15 text-xs font-bold text-emerald-900 transition hover:border-emerald-800 hover:bg-emerald-50"
        >
          View Details
        </Link>
        <button
          type="button"
          onClick={handleAdd}
          className={`flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm font-black transition-all ${
            added
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-emerald-900 text-white shadow-sm hover:bg-emerald-700 hover:shadow-md'
          }`}
        >
          {added ? <FaCheck /> : <FaShoppingCart />}
          {added ? 'Added to Cart' : 'Add to Cart'}
        </button>
      </div>
    </div>
  );
}

// ---------------- CATEGORY ROW (slider) ----------------
function CategoryRow({ title, subtitle, items, myList, onToggleSave, onAddToCart, ranked, onSeeAll }) {
  const ref = useRef(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const itemCount = items ? items.length : 0;

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return undefined;
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [update, itemCount]);

  const scrollByDir = (dir) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(el.clientWidth - 120, 240), behavior: 'smooth' });
  };

  if (!items || items.length === 0) return null;

  return (
    <section className="group/row relative py-4">
      <div className="mb-2 flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="text-lg font-extrabold text-gray-900 sm:text-xl">{title}</h2>
          {subtitle ? <p className="text-xs text-gray-500">{subtitle}</p> : null}
        </div>
        {onSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            See all
          </button>
        ) : null}
      </div>

      <div className="relative">
        <button
          type="button"
          aria-label="Scroll left"
          onClick={() => scrollByDir(-1)}
          className={`absolute left-0 top-0 z-30 hidden h-full w-10 items-center justify-center rounded-l-xl bg-black/30 text-white backdrop-blur-sm transition hover:bg-black/60 md:flex ${
            atStart ? 'pointer-events-none opacity-0' : 'opacity-0 group-hover/row:opacity-100'
          }`}
        >
          <FaChevronLeft />
        </button>

        <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
          {items.map((p, i) => (
            <ServiceCard
              key={p._id || p.id || `${p.title}-${i}`}
              pkg={p}
              saved={myList.includes(p._id)}
              onToggleSave={onToggleSave}
              onAddToCart={onAddToCart}
              rank={ranked && i < 5 ? i + 1 : null}
            />
          ))}
        </div>

        <button
          type="button"
          aria-label="Scroll right"
          onClick={() => scrollByDir(1)}
          className={`absolute right-0 top-0 z-30 hidden h-full w-10 items-center justify-center rounded-r-xl bg-black/30 text-white backdrop-blur-sm transition hover:bg-black/60 md:flex ${
            atEnd ? 'pointer-events-none opacity-0' : 'opacity-0 group-hover/row:opacity-100'
          }`}
        >
          <FaChevronRight />
        </button>
      </div>
    </section>
  );
}

// ---------------- MAIN PAGE ----------------
export default function ServicesPage() {
  const [params, setParams] = useSearchParams();
  const { addToCart } = useCart();
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rawQuery, setRawQuery] = useState(() => params.get('q') || '');
  const [query, setQuery] = useState(() => params.get('q') || '');
  const [myList, setMyList] = useState(readMyList());
  const [scrolled, setScrolled] = useState(false);

  const requestedChip = params.get('cat') || 'All';
  const chip = CHIPS.find((category) => category.toLowerCase() === requestedChip.toLowerCase()) || 'All';

  // load packages once
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const data = await fetchPackages();
        if (live) setPackages(data);
      } catch (e) {
        if (live) setError('Packages load nahi huay — backend (port 5000) chal raha hai?');
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, []);

  // Keep the search field in sync with browser back/forward navigation.
  useEffect(() => {
    const q = params.get('q') || '';
    setRawQuery((current) => current === q ? current : q);
  }, [params]);

  // 300ms debounce
  useEffect(() => {
    const t = setTimeout(() => setQuery(rawQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [rawQuery]);

  // URL sync for q (shareable search)
  useEffect(() => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if ((next.get('q') || '') === query) return current;
      if (query) next.set('q', query); else next.delete('q');
      return next;
    }, { replace: true });
  }, [query, setParams]);

  // compact header on scroll
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const setChip = (c) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (c === 'All') next.delete('cat'); else next.set('cat', c);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const setPopularSearch = (term) => {
    setRawQuery(term);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('q', term);
      next.delete('cat');
      return next;
    });
  };

  const resetFilters = () => {
    setRawQuery('');
    setQuery('');
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('q');
      next.delete('cat');
      return next;
    });
  };

  const toggleSave = (pkg) => {
    const id = String(pkg._id || pkg.id);
    setMyList((prev) => {
      let next;
      if (prev.includes(id)) {
        next = prev.filter((x) => String(x) !== id);
        toast('Removed from My List');
      } else {
        next = [id, ...prev.map(String)];
        toast('Saved to My List');
      }
      writeMyList(next);
      return next;
    });
  };

  const handleAddToCart = (pkg) => {
    addToCart(pkg, 1);
    toast.success(`${pkg.title || 'Service'} added to cart`);
  };

  const season = (() => {
    const month = new Date().getMonth();
    return SEASONS.find((item) => item.months.includes(month)) || SEASONS[SEASONS.length - 1];
  })();
  const featured = packages.find((pkg) => pkg.title.toLowerCase() === season.pkg.toLowerCase()) ||
    packages.find((pkg) => categoryOf(pkg) === 'umrah') || packages[0];

  // -------- derived data --------
  const results = useMemo(() => {
    if (!query && chip === 'All') return null;
    return packages.filter((pkg) =>
      (!query || searchPackages([pkg], query).length > 0) &&
      matchesServiceCategory(pkg, chip)
    );
  }, [packages, query, chip]);

  const categoryRows = useMemo(() => {
    const rows = [
      { key: 'umrah', title: 'Umrah Badal', items: packages.filter((pkg) => categoryOf(pkg) === 'umrah') },
      { key: 'hajj', title: 'Hajj Badal', items: packages.filter((pkg) => categoryOf(pkg) === 'hajj') },
      ...DONATION_SUBCATEGORY.map((group) => ({
        key: group.id,
        title: group.title,
        items: packages.filter((pkg) =>
          categoryOf(pkg) === 'donation' && subCategoryOf(pkg) === group.title
        ),
      })),
    ];
    const included = new Set(rows.flatMap((row) => row.items.map((pkg) => pkg._id)));
    const uncategorized = packages.filter((pkg) => !included.has(pkg._id));
    if (uncategorized.length) rows.push({ key: 'other', title: 'Other Services', items: uncategorized });
    return rows.filter((row) => row.items.length);
  }, [packages]);

  // -------- rows (chip-aware, data-driven) --------
  const hasFilters = Boolean(query) || chip !== 'All';

  return (
    <div className="min-h-screen bg-white pb-16 font-outfit">
      <PageStyles />

      {/* STICKY SEARCH HEADER */}
      <header
        className={`sticky top-16 z-40 border-b transition-all ${
          scrolled ? 'border-gray-200 bg-white/90 shadow-sm backdrop-blur' : 'border-transparent bg-white'
        }`}
      >
        <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-4 py-3">
          <div className="relative flex-1">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={rawQuery}
              onChange={(e) => setRawQuery(e.target.value)}
              placeholder="Search sadaqah, Umrah, Hajj..."
              className="w-full rounded-full border border-gray-200 bg-gray-50 py-2 pl-10 pr-10 text-sm outline-none focus:border-emerald-600 focus:bg-white"
            />
            {rawQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setRawQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                <FaTimes />
              </button>
            ) : null}
          </div>
        </div>

        {/* popular search chips — khali search par */}
        {!rawQuery ? (
          <div className="no-scrollbar mx-auto flex max-w-[1280px] gap-2 overflow-x-auto px-4 pb-2">
            <span className="self-center whitespace-nowrap text-xs text-gray-400">Popular:</span>
            {POPULAR_SEARCHES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setPopularSearch(s)}
                className="shrink-0 rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600 hover:bg-emerald-50 hover:text-emerald-700"
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      {/* CATEGORY CHIPS */}
      <div className="no-scrollbar mx-auto flex max-w-[1280px] gap-2 overflow-x-auto px-4 py-3">
        {CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setChip(c)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              chip === c
                ? 'bg-emerald-800 text-white shadow'
                : 'bg-gray-100 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* SPOTLIGHT HERO */}
      {!hasFilters && featured ? (
        <section className="mx-4 sm:mx-auto sm:max-w-[1280px]">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-950 via-emerald-800 to-emerald-600 p-6 sm:p-10">
            <div className="max-w-xl">
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">{season.title}</p>
              <h1 className="mt-1 text-2xl font-black leading-tight text-white sm:text-4xl">{season.line}</h1>
              <p className="mt-2 text-sm text-emerald-100">
                {featured.title} — {money(featured.price)}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link
                  to={`/service/${encodeURIComponent(featured._id)}`}
                  className="inline-flex h-11 items-center rounded-full border border-white/30 bg-white/10 px-5 text-sm font-bold text-white backdrop-blur transition hover:bg-white hover:text-emerald-950"
                >
                  View Details
                </Link>
                <button
                  type="button"
                  onClick={() => handleAddToCart(featured)}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-amber-400 px-5 text-sm font-black text-emerald-950 shadow-lg transition hover:-translate-y-0.5 hover:bg-amber-300"
                >
                  <FaShoppingCart /> Add to Cart
                </button>
              </div>
            </div>
            <img
              src={imgSrc(featured.image)}
              alt={featured.title}
              loading="lazy"
              className="absolute right-6 top-1/2 hidden h-44 w-64 -translate-y-1/2 rounded-xl object-cover shadow-2xl lg:block"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          </div>
        </section>
      ) : null}

      {/* BODY */}
      <main className="mx-auto max-w-[1280px] px-4">
        {loading ? (
          <div>{[0, 1, 2].map((i) => <SkeletonRow key={i} />)}</div>
        ) : error ? (
          <div className="my-10 rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <p className="font-bold text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setLoading(true);
                fetchPackages()
                  .then(setPackages)
                  .catch(() => setError('Could not load services. Please check the server connection and retry.'))
                  .finally(() => setLoading(false));
              }}
              className="mt-4 rounded-full bg-emerald-800 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700"
            >
              Retry
            </button>
          </div>
        ) : results ? (
          // -------- SEARCH MODE --------
          <section className="py-4">
            <div className="mb-4 flex items-center gap-3">
              <h2 className="text-lg font-extrabold text-gray-900">
                {results.length} service{results.length !== 1 ? 's' : ''}
                {query ? <> matching &quot;{query}&quot;</> : null}
                {chip !== 'All' ? <> in {chip}</> : null}
              </h2>
              <button
                type="button"
                onClick={resetFilters}
                className="flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-600 hover:bg-gray-200"
              >
                <FaTimes /> Reset filters
              </button>
            </div>
            {results.length === 0 ? (
              <div className="rounded-2xl border border-gray-200 bg-gray-50 p-10 text-center">
                <p className="font-semibold text-gray-700">Kuch nahi mila — try these:</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {POPULAR_SEARCHES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setPopularSearch(s)}
                      className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-emerald-700 shadow-sm hover:bg-emerald-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {results.map((p) => (
                  <ServiceCard
                    key={p._id || p.id || p.title}
                    pkg={p}
                    fluid
                    saved={myList.some((id) => String(id) === String(p._id || p.id))}
                    onToggleSave={toggleSave}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          // -------- NETFLIX ROWS --------
          <div>
            {categoryRows.map((row) => (
              <CategoryRow
                key={row.key}
                title={row.title}
                items={row.items}
                myList={myList.map(String)}
                onToggleSave={toggleSave}
                onAddToCart={handleAddToCart}
              />
            ))}
            {categoryRows.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-500">No services are available yet.</p>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}