// Buyer's Dor-Dam history: live, countered, won and closed negotiations.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Timer, Users } from 'lucide-react';
import { GroupProgress } from '../components/TogetherPanel';
import { api } from '../lib/api';
import { taka, timeLeft, relative } from '../lib/format';
import { useCart } from '../context/CartContext';
import { useSocketEvent } from '../context/RealtimeContext';
import { Spinner, Empty, PageHeader, OfferChip, ProductImage } from '../components/ui';

export default function Deals() {
  const [offers, setOffers] = useState(null);
  const [groups, setGroups] = useState([]);
  const { addDeal } = useCart();
  const navigate = useNavigate();
  const load = () => api.get('/offers').then((d) => setOffers(d.offers));
  useEffect(() => { load(); api.get('/groups/mine').then((d) => setGroups(d.groups)); }, []);
  useSocketEvent('offer:update', load);
  useSocketEvent('group:update', () => api.get('/groups/mine').then((d) => setGroups(d.groups)));

  if (!offers) return <Spinner />;
  if (!offers.length && !groups.length) return <Empty title="No offers yet" action={<Link className="btn btn-primary" to="/shop?dordam=1">Find items open to offers</Link>}>Look for “Dor-Dam open” on a product and name your price.</Empty>;

  return (
    <div>
      <PageHeader title="Deals and groups">Your Dor-Dam offers and Haat Together groups, with what the makers said.</PageHeader>
      {groups.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><Users size={18} aria-hidden="true" /> My groups</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {groups.map((g) => (
              <li key={g.id}>
                <Link to={`/together/${g.id}`} className="tile flex items-center gap-4 p-4 hover:border-ink/40">
                  <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-mist"><ProductImage src={g.product.image_url} alt="" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{g.product.title}</p>
                    <p className="text-sm text-ink-2">{g.status === 'open' ? `${g.spots_left} to go, ${timeLeft(g.expires_at)}` : g.status === 'complete' ? `Unlocked ${taka(g.group_price)}` : 'Closed'}</p>
                  </div>
                  <GroupProgress group={g} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {offers.length > 0 && <h2 className="mb-3 text-xl font-bold">Dor-Dam offers</h2>}
      <ul className="grid gap-3 md:grid-cols-2">
        {offers.map((o) => (
          <li key={o.id} className={`tile flex gap-4 p-4 ${o.status === 'accepted' ? 'stitch' : ''}`}>
            <Link to={`/product/${o.slug}`} className="size-24 shrink-0 overflow-hidden rounded-2xl bg-mist"><ProductImage src={o.image_url} alt="" /></Link>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/product/${o.slug}`} className="font-semibold leading-snug hover:underline">{o.title}</Link>
                <OfferChip status={o.status} />
              </div>
              <p className="text-sm text-ink-2">{o.shop_name}, {relative(o.updated_at)}</p>
              <p className="num text-sm">
                <span className="text-lg font-bold">{taka(o.amount)}</span>
                <span className="ml-2 text-ink-3 line-through">{taka(o.list_price)}</span>
                <span className="ml-2 text-ink-2">× {o.quantity}</span>
              </p>
              <div className="mt-auto flex flex-wrap items-center gap-2">
                {o.status === 'accepted' && (
                  <>
                    <button className="btn btn-primary btn-sm" onClick={async () => { if (await addDeal(o.id)) navigate('/cart'); }}>Add to cart</button>
                    <span className="inline-flex items-center gap-1 text-xs text-ink-2"><Timer size={12} aria-hidden="true" /> {timeLeft(o.expires_at)}</span>
                  </>
                )}
                {['pending', 'countered'].includes(o.status) && <Link className="btn btn-ghost btn-sm" to={`/product/${o.slug}`}>Respond</Link>}
                <Link className="text-sm text-ink-3 hover:text-ink" to={`/messages?c=${o.conversation_id}`}>Conversation</Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
