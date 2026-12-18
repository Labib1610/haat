// Home: a Bento grid. One elevated tile (featured product), one bold tile (Dor-Dam).
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Handshake, Truck, Users, Store } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { recentProductIds } from '../lib/recent';
import { api } from '../lib/api';
import { taka } from '../lib/format';
import ProductCard from '../components/ProductCard';
import { Spinner } from '../components/ui';

export default function Home() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();
  const [extra, setExtra] = useState({ recent: [], feed: [] });

  // Personal rows: recently viewed (this browser) and new pieces from followed shops
  useEffect(() => {
    const ids = recentProductIds();
    Promise.all([
      ids.length ? api.get(`/products?ids=${ids.join(',')}&limit=12`).then((d) => ids.map((id) => d.items.find((p) => p.id === id)).filter(Boolean)) : [],
      user ? api.get('/feed').then((d) => d.items.slice(0, 4)).catch(() => []) : [],
    ]).then(([recent, feed]) => setExtra({ recent: recent.slice(0, 4), feed }));
  }, [user]);

  useEffect(() => {
    Promise.all([
      api.get('/products?featured=1&limit=8&sort=rating'),
      api.get('/categories'),
      api.get('/products?sort=popular&limit=4'),
    ]).then(async ([featured, cats, popular]) => {
      const spotlight = featured.items.find((p) => p.category_slug === 'nakshi-kantha') || featured.items[0];
      const shop = spotlight ? (await api.get(`/shops/${spotlight.seller_id}`)).shop : null;
      setData({ featured: featured.items, categories: cats.categories, popular: popular.items, shop });
    }).catch(() => setData({ featured: [], categories: [], popular: [], shop: null }));
  }, []);

  if (!data) return <Spinner />;
  // Lead with a kantha when one is featured: it's the most recognisable Bangladeshi craft.
  const hero = data.featured.find((p) => p.category_slug === 'nakshi-kantha') || data.featured[0];

  return (
    <div className="grid auto-rows-[minmax(0,auto)] grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
      {/* Hero */}
      <section className="tile flex flex-col justify-between gap-8 p-7 sm:p-10 md:col-span-6 lg:col-span-8">
        <div>
          <h1 className="max-w-2xl text-4xl font-bold sm:text-5xl lg:text-[3.6rem]" style={{ fontStretch: '115%' }}>
            Handmade in Bangladesh, priced by conversation.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-2">
            Kantha, jamdani, river clay and bell metal, bought straight from the people who make them.
            Many makers take offers: name your price and they answer live.
          </p>
        </div>
        <form role="search" className="flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); navigate(`/shop?q=${encodeURIComponent(q)}`); }}>
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input className="input h-13 rounded-full pl-11 text-base" placeholder="Try “kantha throw” or “honey”" value={q}
              onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
          </div>
          <button className="btn btn-primary h-13 px-6">Search</button>
        </form>
      </section>

      {/* Dor-Dam: the bold tile */}
      <section className="stitch flex flex-col justify-between gap-6 rounded-[var(--radius-tile)] bg-mustard p-7 md:col-span-6 lg:col-span-4">
        <div>
          <h2 className="flex items-center gap-2 text-3xl font-bold"><Handshake aria-hidden="true" /> Dor-Dam</h2>
          <p className="mt-2 text-ink/80">Haggle like you would at the village haat. The maker, or their Dor-Dam assistant, replies in seconds.</p>
        </div>
        <div className="flex flex-col gap-2 text-sm" aria-label="Example negotiation">
          <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-white">Would you take {taka(5800)} for the lotus kantha?</p>
          <p className="max-w-[85%] rounded-2xl rounded-bl-md bg-white px-4 py-2.5">Counter-offer: {taka(6300)}. It took Rokeya five weeks.</p>
          <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-white">Deal at {taka(6300)}.</p>
        </div>
        <Link to="/shop?dordam=1" className="btn btn-primary self-start">Browse items open to offers</Link>
      </section>

      {/* Featured: the one elevated tile */}
      {hero && <ProductCard product={hero} size="lg" className="md:col-span-6 lg:col-span-5 lg:row-span-2" />}

      {/* Categories */}
      <section className="tile p-6 md:col-span-6 lg:col-span-7">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-2xl font-bold">Browse by craft</h2>
          <Link to="/shop" className="text-sm font-semibold underline-offset-4 hover:underline">All products</Link>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {data.categories.map((c) => (
            <Link key={c.id} to={`/shop?category=${c.slug}`}
              className="group flex flex-col justify-between gap-6 rounded-2xl p-4 transition-colors hover:brightness-95"
              style={{ background: `${c.color}14` }}>
              <span className="block h-1.5 w-10 rounded-full" style={{ background: c.color }} aria-hidden="true" />
              <span>
                <span className="block font-semibold leading-tight">{c.name}</span>
                <span className="num text-xs text-ink-3">{c.product_count} items</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* How Dor-Dam works: a real sequence, so it's numbered */}
      <section className="tile p-6 md:col-span-6 lg:col-span-7">
        <h2 className="text-2xl font-bold">How haggling works here</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            ['Make an offer', 'Pick a price below the tag on any item marked “Dor-Dam open”. You get three tries.'],
            ['The maker answers', 'Fair offers are accepted on the spot. Low ones get a counter. The rest go to the maker, live.'],
            ['Your price is held', 'An agreed price waits in your cart for 24 hours, then you check out as usual.'],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="num grid size-8 shrink-0 place-items-center rounded-full border-2 border-dashed border-mustard font-bold">{i + 1}</span>
              <div><p className="font-semibold">{t}</p><p className="mt-1 text-sm text-ink-2">{d}</p></div>
            </li>
          ))}
        </ol>
      </section>

      {/* Seller spotlight */}
      {data.shop && (
        <section className="flex flex-col justify-between gap-6 rounded-[var(--radius-tile)] bg-ink p-7 text-white md:col-span-3 lg:col-span-4">
          <div>
            <p className="text-sm text-white/60">Workshop of the week, {data.shop.city}</p>
            <h2 className="mt-1 text-3xl font-bold">{data.shop.shop_name}</h2>
            <p className="mt-3 text-white/80">{data.shop.shop_bio}</p>
          </div>
          <div className="flex items-center justify-between">
            <span className="num text-sm text-white/70">{data.shop.products} items, {data.shop.sold} sold</span>
            <Link to={`/shops/${data.shop.id}`} className="btn btn-mustard btn-sm">Visit shop</Link>
          </div>
        </section>
      )}

      {/* Popular */}
      <section className="md:col-span-6 lg:col-span-8">
        <h2 className="mb-3 px-1 text-2xl font-bold">Most bought this month</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {data.popular.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      </section>

      {extra.feed.length > 0 && (
        <section className="md:col-span-6 lg:col-span-12">
          <div className="mb-3 flex items-baseline justify-between px-1">
            <h2 className="text-2xl font-bold">New from shops you follow</h2>
            <Link to="/following" className="text-sm font-semibold underline-offset-4 hover:underline">See all</Link>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{extra.feed.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </section>
      )}
      {extra.recent.length > 0 && (
        <section className="md:col-span-6 lg:col-span-12">
          <h2 className="mb-3 px-1 text-2xl font-bold">Recently viewed</h2>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{extra.recent.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </section>
      )}

      {/* Service promises */}
      <section className="tile flex items-start gap-4 p-6 md:col-span-2 lg:col-span-4">
        <Truck className="mt-1 shrink-0" aria-hidden="true" />
        <div><h3 className="text-lg font-bold">Track every parcel</h3>
          <p className="mt-1 text-sm text-ink-2">See each step from the workshop to your door, updated live. Free delivery on orders over {taka(1500)} per shop.</p></div>
      </section>
      <section className="tile flex items-start gap-4 p-6 md:col-span-2 lg:col-span-4">
        <Users className="mt-1 shrink-0" aria-hidden="true" />
        <div><h3 className="text-lg font-bold">Cheaper together</h3>
          <p className="mt-1 text-sm text-ink-2">Some pieces have a group price. Start a group, send the link to friends on WhatsApp, and everyone pays less once it fills.</p>
          <Link to="/shop?together=1" className="mt-3 inline-block text-sm font-semibold underline underline-offset-4">See group deals</Link></div>
      </section>
      <section className="tile flex items-start gap-4 p-6 md:col-span-2 lg:col-span-4">
        <Store className="mt-1 shrink-0" aria-hidden="true" />
        <div><h3 className="text-lg font-bold">Make something?</h3>
          <p className="mt-1 text-sm text-ink-2">Open a shop in two minutes, set your own haggling rules, and get paid when you ship.</p>
          <Link to="/register?seller=1" className="mt-3 inline-block text-sm font-semibold underline underline-offset-4">Open a shop</Link></div>
      </section>
    </div>
  );
}
