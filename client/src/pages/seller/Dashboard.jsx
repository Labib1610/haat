import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Handshake, PackageCheck, AlertTriangle, Plus } from 'lucide-react';
import { api } from '../../lib/api';
import { taka } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../context/RealtimeContext';
import SellerNav from '../../components/SellerNav';
import SalesChart from '../../components/SalesChart';
import { Spinner, PageHeader } from '../../components/ui';

export default function SellerDashboard() {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const load = () => api.get('/seller/stats').then(setS);
  useEffect(() => { load(); }, []);
  useSocketEvent('offer:update', load);
  useSocketEvent('order:update', load);

  if (!s) return <Spinner />;
  return (
    <div>
      <PageHeader title={user.role === 'admin' ? 'Marketplace overview' : user.shop_name || 'Your shop'}
        actions={<Link to="/seller/products/new" className="btn btn-primary"><Plus size={17} aria-hidden="true" /> Add product</Link>}>
        {user.role === 'admin' ? 'Admins see every shop here.' : 'Orders, offers and stock at a glance. Updates arrive live.'}
      </PageHeader>
      <SellerNav badge={{ '/seller/offers': s.openOffers, '/seller/orders': s.toShip }} />

      <div className="grid gap-4 md:grid-cols-6 lg:grid-cols-12">
        <section className="flex flex-col justify-between gap-6 rounded-[var(--radius-tile)] bg-ink p-7 text-white md:col-span-6 lg:col-span-5">
          <div>
            <p className="text-white/70">Paid revenue, all time</p>
            <p className="num mt-1 text-5xl font-bold">{taka(s.revenue)}</p>
          </div>
          <p className="text-sm text-white/70">{s.dealsWon} {s.dealsWon === 1 ? 'sale' : 'sales'} closed through Dor-Dam</p>
        </section>

        <Link to="/seller/offers" className="stitch flex flex-col justify-between gap-4 rounded-[var(--radius-tile)] bg-mustard-soft p-6 md:col-span-3 lg:col-span-3">
          <Handshake aria-hidden="true" />
          <div><p className="num text-4xl font-bold">{s.openOffers}</p><p className="text-sm text-ink-2">Offers waiting for your answer</p></div>
        </Link>

        <Link to="/seller/orders" className="tile flex flex-col justify-between gap-4 p-6 hover:border-ink/40 md:col-span-3 lg:col-span-2">
          <PackageCheck aria-hidden="true" />
          <div><p className="num text-4xl font-bold">{s.toShip}</p><p className="text-sm text-ink-2">To pack or ship</p></div>
        </Link>

        <Link to="/seller/products" className="tile flex flex-col justify-between gap-4 p-6 hover:border-ink/40 md:col-span-6 lg:col-span-2">
          <AlertTriangle aria-hidden="true" className={s.lowStock ? 'text-sindoor' : ''} />
          <div><p className="num text-4xl font-bold">{s.lowStock}</p><p className="text-sm text-ink-2">of {s.products} products have 3 or fewer left</p></div>
        </Link>

        <section className="tile p-6 md:col-span-6 lg:col-span-8">
          <h2 className="mb-4 text-xl font-bold">Last 14 days</h2>
          <SalesChart data={s.salesByDay} />
        </section>

        <section className="stitch flex flex-col gap-4 rounded-[var(--radius-tile)] bg-mustard-soft p-6 md:col-span-6 lg:col-span-4">
          <h2 className="text-xl font-bold">How Dor-Dam is working</h2>
          <dl className="grid grid-cols-2 gap-4">
            <div><dt className="text-sm text-ink-2">Offers received</dt><dd className="num text-3xl font-bold">{s.dordam.offers || 0}</dd></div>
            <div><dt className="text-sm text-ink-2">Became sales</dt><dd className="num text-3xl font-bold">{s.dordam.offers ? Math.round((100 * (s.dordam.deals || 0)) / s.dordam.offers) : 0}%</dd></div>
            <div><dt className="text-sm text-ink-2">Average discount given</dt><dd className="num text-3xl font-bold">{s.dordam.avg_discount ?? 0}%</dd></div>
            <div><dt className="text-sm text-ink-2">Answered by assistant</dt><dd className="num text-3xl font-bold">{s.dordam.answered_by_assistant || 0}</dd></div>
          </dl>
        </section>

        <section className="tile p-6 md:col-span-6 lg:col-span-8">
          <h2 className="mb-3 text-xl font-bold">Best sellers, last 30 days</h2>
          {s.topProducts.length === 0 ? <p className="text-sm text-ink-2">No paid sales in the last 30 days yet.</p> : (
            <ol className="divide-y divide-line">
              {s.topProducts.map((t, i) => (
                <li key={t.title} className="flex items-center gap-4 py-2.5">
                  <span className="num w-5 text-ink-3">{i + 1}</span>
                  <span className="flex-1 font-semibold">{t.title}</span>
                  <span className="num text-sm text-ink-2">{t.units} sold</span>
                  <span className="num w-24 text-right font-bold">{taka(t.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="tile flex flex-col justify-between gap-3 p-6 md:col-span-6 lg:col-span-4">
          <h2 className="text-xl font-bold">Followers</h2>
          <p className="num text-5xl font-bold">{s.followers}</p>
          <p className="text-sm text-ink-2">People who get a notification when you list something new.</p>
        </section>
      </div>
    </div>
  );
}
