// Shops you follow + a feed of their newest pieces.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import ProductCard from '../components/ProductCard';
import { Spinner, Empty, PageHeader } from '../components/ui';

export default function Following() {
  const [data, setData] = useState(null);
  useEffect(() => {
    Promise.all([api.get('/following'), api.get('/feed')]).then(([f, feed]) => setData({ shops: f.shops, items: feed.items }));
  }, []);
  if (!data) return <Spinner />;
  if (!data.shops.length) {
    return <Empty title="You're not following any workshops yet" action={<Link to="/shop" className="btn btn-primary">Find a workshop</Link>}>
      Follow a shop from its page or a product, and its new pieces will show up here and in your notifications.
    </Empty>;
  }
  return (
    <div className="flex flex-col gap-8">
      <div>
        <PageHeader title="Following">New pieces from the workshops you follow, newest first.</PageHeader>
        <ul className="flex gap-3 overflow-x-auto pb-2">
          {data.shops.map((s) => (
            <li key={s.id} className="shrink-0">
              <Link to={`/shops/${s.id}`} className="tile flex w-64 flex-col gap-1 p-4 hover:border-ink/40">
                <span className="font-semibold">{s.shop_name || s.name}</span>
                <span className="text-sm text-ink-2">{s.city}, {s.products} items, {s.followers} followers</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <section>
        <h2 className="mb-3 text-2xl font-bold">Latest from your workshops</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{data.items.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      </section>
    </div>
  );
}
