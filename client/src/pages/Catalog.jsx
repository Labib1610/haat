// Product catalog: search + filters (category, price, rating, Dor-Dam, stock) + sort + pagination.
// All filter state lives in the URL so results are shareable and the back button works.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { SlidersHorizontal, X, Star } from 'lucide-react';
import { api, qs } from '../lib/api';
import ProductCard from '../components/ProductCard';
import { Spinner, Empty, Pagination } from '../components/ui';

const SORTS = [
  ['newest', 'Newest'],
  ['popular', 'Most bought'],
  ['rating', 'Top rated'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
];

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [result, setResult] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const f = Object.fromEntries(params.entries());
  const [price, setPrice] = useState({ min: f.minPrice || '', max: f.maxPrice || '' });

  useEffect(() => { api.get('/categories').then((d) => setCategories(d.categories)); }, []);
  useEffect(() => {
    setResult(null);
    api.get(`/products${qs({ ...f, limit: 12 })}`).then(setResult).catch(() => setResult({ items: [], total: 0, page: 1, pages: 1 }));
    setPrice({ min: f.minPrice || '', max: f.maxPrice || '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString()]);

  const set = (patch) => {
    const next = { ...f, ...patch };
    if (!('page' in patch)) delete next.page;
    for (const k of Object.keys(next)) if (next[k] === '' || next[k] == null || next[k] === false) delete next[k];
    setParams(next);
  };
  const activeCat = categories.find((c) => c.slug === f.category);
  const activeCount = ['category', 'minPrice', 'maxPrice', 'minRating', 'dordam', 'together', 'inStock'].filter((k) => f[k]).length;

  const filters = (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 font-semibold">Craft</legend>
        <div className="flex flex-col gap-1">
          <button className={clsx('rounded-xl px-3 py-2 text-left text-sm', !f.category ? 'bg-ink text-white' : 'hover:bg-mist')} onClick={() => set({ category: '' })}>All crafts</button>
          {categories.map((c) => (
            <button key={c.id} onClick={() => set({ category: c.slug })}
              className={clsx('flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm', f.category === c.slug ? 'bg-ink text-white' : 'hover:bg-mist')}>
              <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: c.color }} aria-hidden="true" />{c.name}</span>
              <span className="num text-xs opacity-70">{c.product_count}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-semibold">Price (৳)</legend>
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); set({ minPrice: price.min, maxPrice: price.max }); }}>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-2">Min</span>
              <input className="input h-10 w-full min-w-0 px-3" inputMode="numeric" placeholder={result?.priceRange ? String(result.priceRange.min) : '0'}
                value={price.min} onChange={(e) => setPrice((p) => ({ ...p, min: e.target.value.replace(/\D/g, '') }))} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-2">Max</span>
              <input className="input h-10 w-full min-w-0 px-3" inputMode="numeric" placeholder={result?.priceRange ? String(result.priceRange.max) : 'Any'}
                value={price.max} onChange={(e) => setPrice((p) => ({ ...p, max: e.target.value.replace(/\D/g, '') }))} />
            </label>
          </div>
          <button className="btn btn-ghost btn-sm w-full">Apply price</button>
        </form>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-semibold">Rating</legend>
        <div className="flex flex-wrap gap-2">
          {[4.5, 4, 3].map((r) => (
            <button key={r} onClick={() => set({ minRating: f.minRating === String(r) ? '' : r })}
              className={clsx('chip border', f.minRating === String(r) ? 'border-ink bg-ink text-white' : 'border-line bg-white')}>
              <Star size={12} className="fill-mustard text-mustard" aria-hidden="true" /> {r}+
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-semibold">Show only</legend>
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-ink" checked={!!f.dordam} onChange={(e) => set({ dordam: e.target.checked ? 1 : '' })} />
          Open to Dor-Dam offers
        </label>
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-ink" checked={!!f.together} onChange={(e) => set({ together: e.target.checked ? 1 : '' })} />
          Group price available (Haat Together)
        </label>
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-ink" checked={!!f.inStock} onChange={(e) => set({ inStock: e.target.checked ? 1 : '' })} />
          In stock
        </label>
      </fieldset>
      {activeCount > 0 && <button className="btn btn-ghost btn-sm self-start" onClick={() => setParams(f.q ? { q: f.q } : {})}>Clear filters</button>}
    </div>
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">
            {f.q ? `Results for “${f.q}”` : activeCat ? activeCat.name : f.dordam ? 'Open to offers' : f.together ? 'Cheaper together' : 'All handmade goods'}
          </h1>
          <p className="mt-2 text-ink-2">
            {activeCat?.blurb || (f.dordam ? 'Every item here takes Dor-Dam offers. Name your price on the product page.'
              : f.together ? 'Start a group with friends and everyone pays the group price.' : 'Straight from workshops across Bangladesh.')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-ghost btn-sm lg:hidden" onClick={() => setShowFilters(true)}>
            <SlidersHorizontal size={16} aria-hidden="true" /> Filters{activeCount ? ` (${activeCount})` : ''}
          </button>
          <label className="sr-only" htmlFor="sort">Sort by</label>
          <select id="sort" className="input h-9 w-auto rounded-full bg-white text-sm" value={f.sort || 'newest'} onChange={(e) => set({ sort: e.target.value })}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="tile hidden self-start p-5 lg:block">{filters}</aside>

        {showFilters && (
          <div className="fixed inset-0 z-50 bg-ink/40 lg:hidden" onClick={() => setShowFilters(false)}>
            <div className="animate-pop absolute inset-y-0 right-0 w-[86%] max-w-sm overflow-y-auto bg-white p-5" onClick={(e) => e.stopPropagation()}>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold">Filters</h2>
                <button className="grid size-10 place-items-center rounded-full hover:bg-mist" onClick={() => setShowFilters(false)} aria-label="Close filters"><X size={20} /></button>
              </div>
              {filters}
            </div>
          </div>
        )}

        <section aria-live="polite">
          {!result ? <Spinner /> : result.items.length === 0 ? (
            <Empty title="Nothing matches yet" action={<button className="btn btn-primary" onClick={() => setParams({})}>Show all products</button>}>
              Try a broader search, a different craft, or widen the price range.
            </Empty>
          ) : (
            <>
              <p className="num mb-3 text-sm text-ink-3">{result.total} {result.total === 1 ? 'item' : 'items'}</p>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                {result.items.map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
              <Pagination page={result.page} pages={result.pages} onChange={(page) => set({ page })} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
