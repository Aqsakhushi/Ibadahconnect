// IbadahConnect - Netflix rows configuration (FILE 1/4 - rebuilt defensive version)
// Location: src/components/netflix/rowsConfig.js
// Used by: ServicesPage.jsx, PackageCard.jsx, Row.jsx

/* ------------------------------- constants ------------------------------- */

export const CATEGORY_CHIPS = [
  { id: 'umrah', label: 'Umrah Badal' },
  { id: 'hajj', label: 'Hajj Badal' },
  { id: 'donation', label: 'Donations' },
  { id: 'under5k', label: 'Under PKR 5,000' },
];

export const HOT_CHIPS = [
  { label: 'Iftar', q: 'Iftar' },
  { label: 'Zamzam', q: 'Zamzam' },
  { label: 'Orphan', q: 'Orphan' },
  { label: 'Eid', q: 'Eid' },
  { label: 'Quran', q: 'Quran' },
];

// 5 donation groups (row titles). Matching order:
// 1) DB subCategory value  2) title keywords  3) everything else -> Special group
export const DONATION_SUBCATEGORY = [
  {
    id: 'water-iftar',
    title: 'Water & Iftar',
    keywords: ['water', 'well', 'iftar', 'zamzam', 'thirst', 'roza', 'fasting', 'drink', 'ajwa', 'dates', 'feed', 'pilgrim'],
  },
  {
    id: 'quran-ibadah',
    title: 'Quran & Ibadah',
    keywords: ['quran', 'quraan', 'ibadah', 'ibaadah', 'namaz', 'prayer', 'musallah', 'tasbeeh', 'tasbih', 'imam', 'masjid', 'mosque', 'hijab', 'ihram'],
  },
  {
    id: 'orphans-widows',
    title: 'Orphans, Widows & Families',
    keywords: ['orphan', 'yateem', 'widow', 'family', 'families', 'sponsor', 'child', 'children', 'girl', 'boy', 'roza kushai', 'eid gift'],
  },
  {
    id: 'care-comfort',
    title: 'Care & Comfort',
    keywords: ['care', 'comfort', 'blanket', 'wheelchair', 'medical', 'cloth', 'clothes', 'clothing', 'shelter', 'ration', 'food', 'meal', 'winter', 'summer'],
  },
  {
    id: 'sadaqah-special',
    title: 'Sadaqah Jariya & Special',
    keywords: ['sadaqah', 'sadqa', 'jariya', 'jaria', 'jaariya', 'special', 'eid', 'gift', 'aqiqah', 'aqiqa', 'aqeeqah', 'qurbani', 'tree', 'plant', 'general', 'poor'],
  },
];

// Optional curated popular titles. Empty by default: the Popular row is
// data-driven (popularity/sales fields) with a cheapest-first fallback.
export const POPULAR_TITLES = [];

/* ------------------------------ small helpers ----------------------------- */

export function formatPKR(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 'PKR 0';
  return 'PKR ' + num.toLocaleString('en-PK');
}

const norm = (s) => String(s == null ? '' : s)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/quraan/g, 'quran')
  .replace(/sadqa/g, 'sadaqah')
  .replace(/jaariya|jariah?/g, 'jariya')
  .replace(/yateem/g, 'orphan')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const valuesFrom = (value) => {
  if (Array.isArray(value)) return value.flatMap(valuesFrom);
  if (value && typeof value === 'object') return Object.values(value).flatMap(valuesFrom);
  return value == null ? [] : [String(value)];
};

export function packageSearchText(pkg) {
  const p = pkg || {};
  return norm([
    p.title, p.name, p.desc, p.description, p.shortDescription, p.summary,
    p.category, p.categoryName, p.type, p.serviceType,
    p.subCategory, p.subcategory, p.sub_category, p.group,
    p.keywords, p.tags, p.searchTerms, p.aliases,
  ].flatMap(valuesFrom).join(' '));
}

const pkgId = (p) => String((p && (p._id || p.id)) || '');

const priceOf = (p) => {
  if (!p) return Infinity;
  const raw = p.price != null ? p.price : (p.amount != null ? p.amount : p.cost);
  const n = Number(raw);
  return Number.isFinite(n) ? n : Infinity;
};

const imageOf = (p) => (p && (p.image || p.img || p.imageUrl || p.thumbnail)) || '';

/* --------------------------- category resolution --------------------------- */

export function categoryOf(pkg) {
  const p = pkg || {};
  const cat = norm([p.category, p.categoryName, p.type, p.serviceType].filter(Boolean).join(' '));
  if (cat.includes('umrah')) return 'umrah';
  if (cat.includes('hajj')) return 'hajj';
  if (cat) return 'donation';
  const title = norm([p.title, p.name].filter(Boolean).join(' '));
  if (title.includes('umrah')) return 'umrah';
  if (title.includes('hajj')) return 'hajj';
  return 'donation';
}

export function subCategoryOf(pkg) {
  const p = pkg || {};
  const raw = [p.subCategory, p.subcategory, p.sub_category, p.group, p.category, p.categoryName]
    .filter(Boolean)
    .map(norm);
  for (const dbSub of raw) {
    const hit = DONATION_SUBCATEGORY.find((g) => {
      const t = norm(g.title);
      return t === dbSub || t.startsWith(dbSub) || dbSub.startsWith(t) ||
        g.keywords.some((keyword) => dbSub.includes(norm(keyword)));
    });
    if (hit) return hit.title;
  }

  const title = norm([p.title, p.name].filter(Boolean).join(' '));
  if (title.includes('umrah') && title.includes('poor')) return 'Sadaqah Jariya & Special';

  const titleMatches = DONATION_SUBCATEGORY
    .flatMap((group) => group.keywords
      .filter((keyword) => title.includes(norm(keyword)))
      .map((keyword) => ({ group, keyword: norm(keyword) })))
    .sort((a, b) => b.keyword.length - a.keyword.length);
  if (titleMatches.length) return titleMatches[0].group.title;

  const description = packageSearchText(p);
  for (const group of DONATION_SUBCATEGORY) {
    if (group.keywords.some((keyword) => description.includes(norm(keyword)))) return group.title;
  }
  return 'Sadaqah Jariya & Special'; // catch-all so every donation lands in a row
}

/* ------------------------------- popular row ------------------------------- */

const POP_FIELDS = [
  'popularity', 'popular', 'sold', 'soldCount', 'sold_count',
  'ordersCount', 'orderCount', 'bookings', 'bookingCount',
  'sponsors', 'sponsorsCount', 'views', 'viewCount',
];

function popScore(p) {
  if (!p) return 0;
  for (let i = 0; i < POP_FIELDS.length; i++) {
    const n = Number(p[POP_FIELDS[i]]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

function pickPopular(arr, max) {
  // 1) curated titles (if configured)
  if (POPULAR_TITLES.length) {
    const picked = [];
    for (let i = 0; i < POPULAR_TITLES.length; i++) {
      const t = norm(POPULAR_TITLES[i]);
      const hit = arr.find((p) => norm(p.title) === t);
      if (hit && !picked.includes(hit)) picked.push(hit);
      if (picked.length >= max) break;
    }
    if (picked.length) return picked;
  }
  // 2) data-driven by popularity/sales fields
  const scored = arr
    .filter((p) => popScore(p) > 0)
    .sort((a, b) => popScore(b) - popScore(a));
  if (scored.length) return scored.slice(0, max);

  // 3) fallback: cheapest Umrah, cheapest Hajj, then cheapest donations
  const umrah = arr.filter((p) => categoryOf(p) === 'umrah').sort((a, b) => priceOf(a) - priceOf(b));
  const hajj = arr.filter((p) => categoryOf(p) === 'hajj').sort((a, b) => priceOf(a) - priceOf(b));
  const dons = arr.filter((p) => categoryOf(p) === 'donation').sort((a, b) => priceOf(a) - priceOf(b));
  const out = [];
  const push = (p) => { if (p && out.length < max && !out.includes(p)) out.push(p); };
  push(umrah[0]);
  push(hajj[0]);
  dons.forEach(push);
  umrah.slice(1).forEach(push);
  hajj.slice(1).forEach(push);
  return out;
}

/* ------------------------------ search helpers ----------------------------- */

export function searchPackages(list, query) {
  const q = norm(query);
  if (!q) return [];
  const category = [...DONATION_SUBCATEGORY.map((group) => group.title), 'Umrah Badal', 'Hajj Badal']
    .find((label) => norm(label) === q);
  if (category) return (list || []).filter((pkg) => matchesServiceCategory(pkg, category));

  const tokens = q.split(/\s+/).filter((token) => token !== 'and');
  return (list || []).filter((p) => {
    const hay = packageSearchText(p);
    return tokens.every((t) => hay.includes(t));
  });
}

export function matchesServiceCategory(pkg, category) {
  const selected = norm(category);
  if (!selected || selected === 'all') return true;
  if (selected === 'umrah badal' || selected === 'umrah') return categoryOf(pkg) === 'umrah';
  if (selected === 'hajj badal' || selected === 'hajj') return categoryOf(pkg) === 'hajj';
  if (selected === 'donations' || selected === 'donation') return categoryOf(pkg) === 'donation';

  const group = DONATION_SUBCATEGORY.find((entry) => norm(entry.title) === selected);
  if (!group || categoryOf(pkg) !== 'donation') return false;
  const explicit = norm([
    pkg && pkg.subCategory, pkg && pkg.subcategory, pkg && pkg.sub_category,
    pkg && pkg.group, pkg && pkg.category, pkg && pkg.categoryName,
  ].filter(Boolean).join(' '));
  if (explicit.includes(norm(group.title))) return true;
  const title = norm([pkg && pkg.title, pkg && pkg.name].filter(Boolean).join(' '));
  if (group.keywords.some((keyword) => title.includes(norm(keyword)))) return true;
  return subCategoryOf(pkg) === group.title;
}

export function suggestTitles(list, query) {
  const q = norm(query);
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < (list || []).length; i++) {
    const p = list[i];
    const title = String((p && p.title) || '').trim();
    const t = norm(title);
    if (!t) continue;
    if (tokens.some((w) => t.includes(w))) out.push(title);
    if (out.length >= 6) break;
  }
  return out;
}

/* ------------------------------ rows builder ------------------------------- */

export function filterByCategory(list, cat) {
  const arr = list || [];
  const c = norm(cat);
  if (!c || c === 'all') return arr;
  if (c === 'under5k' || c === 'under-5k' || c === 'under pkr 5,000') {
    return arr.filter((p) => priceOf(p) < 5000);
  }
  if (c === 'donation' || c === 'donations') {
    return arr.filter((p) => categoryOf(p) === 'donation');
  }
  return arr.filter((p) => categoryOf(p) === c);
}

export function spotlightPick(list) {
  const arr = (list || []).filter(Boolean);
  if (!arr.length) return null;
  const withImg = arr.filter((p) => imageOf(p));
  const pool = withImg.length ? withImg : arr;
  const umrah = pool.filter((p) => categoryOf(p) === 'umrah');
  const pool2 = umrah.length ? umrah : pool;
  let best = pool2[0];
  for (let i = 1; i < pool2.length; i++) {
    if (priceOf(pool2[i]) > priceOf(best)) best = pool2[i];
  }
  return best;
}

export function seasonLabel() {
  const months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  return months[new Date().getMonth()] + ' Spotlight';
}

export function buildRows(allPackages, savedIds) {
  const arr = (allPackages || []).filter(Boolean);
  const savedSet = savedIds instanceof Set
    ? savedIds
    : new Set((savedIds || []).map((x) => String(x)));
  const rows = [];

  // 1. My List
  const myList = arr.filter((p) => savedSet.has(pkgId(p)));
  if (myList.length) rows.push({ id: 'my-list', title: 'My List', items: myList });

  // 2. Popular (badges 1..5)
  const popular = pickPopular(arr, 10);
  if (popular.length) {
    rows.push({ id: 'popular', title: 'Popular on IbadahConnect', items: popular, badgeFrom: 1 });
  }

  // 3. Umrah Badal - price ascending
  const umrah = arr
    .filter((p) => categoryOf(p) === 'umrah')
    .sort((a, b) => priceOf(a) - priceOf(b));
  if (umrah.length) {
    rows.push({ id: 'umrah-badal', title: 'Umrah Badal - Economy to VIP', items: umrah });
  }

  // 4. Hajj Badal - price ascending
  const hajj = arr
    .filter((p) => categoryOf(p) === 'hajj')
    .sort((a, b) => priceOf(a) - priceOf(b));
  if (hajj.length) {
    rows.push({ id: 'hajj-badal', title: 'Hajj Badal - Economy to VIP', items: hajj });
  }

  // 5. Donation themed rows (fixed order)
  for (let i = 0; i < DONATION_SUBCATEGORY.length; i++) {
    const g = DONATION_SUBCATEGORY[i];
    const items = arr.filter((p) => categoryOf(p) === 'donation' && subCategoryOf(p) === g.title);
    if (items.length) rows.push({ id: 'donation-' + g.id, title: g.title, items });
  }

  // 6. Under PKR 5,000 - price ascending
  const under5k = arr
    .filter((p) => priceOf(p) < 5000)
    .sort((a, b) => priceOf(a) - priceOf(b));
  if (under5k.length) rows.push({ id: 'under-5k', title: 'Under PKR 5,000', items: under5k });

  return rows;
}