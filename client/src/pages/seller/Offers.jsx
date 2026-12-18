// Seller's Dor-Dam inbox: answer offers live (accept / counter / decline).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import { taka, relative } from '../../lib/format';
import { useSocketEvent } from '../../context/RealtimeContext';
import SellerNav from '../../components/SellerNav';
import { Spinner, PageHeader, Empty, OfferChip, ProductImage } from '../../components/ui';

function OfferRow({ o, onDone }) {
  const [counter, setCounter] = useState(Math.round((o.amount + o.list_price) / 20) * 10);
  const [busy, setBusy] = useState(false);
  const respond = async (action, amount) => {
    setBusy(true);
    try { await api.post(`/offers/${o.id}/respond`, { action, amount }); toast.success(action === 'counter' ? 'Counter-offer sent' : action === 'accept' ? 'Offer accepted' : 'Offer declined'); onDone(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const off = Math.round((1 - o.amount / o.list_price) * 100);
  return (
    <li className={`tile flex flex-wrap gap-4 p-4 ${o.status === 'pending' ? 'stitch' : ''}`}>
      <Link to={`/product/${o.slug}`} className="size-20 shrink-0 overflow-hidden rounded-2xl bg-mist"><ProductImage src={o.image_url} alt="" /></Link>
      <div className="min-w-48 flex-1">
        <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{o.title}</p><OfferChip status={o.status} /></div>
        <p className="text-sm text-ink-2">{o.buyer_name}, {relative(o.updated_at)}. Round {o.rounds} of {o.max_rounds}</p>
        <p className="num mt-1"><span className="text-2xl font-bold">{taka(o.amount)}</span>
          <span className="ml-2 text-sm text-ink-3">list {taka(o.list_price)}, {off}% below, × {o.quantity}</span></p>
      </div>
      {o.status === 'pending' ? (
        <div className="flex w-full flex-col gap-2 sm:w-auto">
          <div className="flex gap-2">
            <button className="btn btn-primary btn-sm flex-1" disabled={busy} onClick={() => respond('accept')}>Accept</button>
            <button className="btn btn-ghost btn-sm flex-1" disabled={busy} onClick={() => respond('reject')}>Decline</button>
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); respond('counter', Number(counter)); }}>
            <input type="number" className="input num h-9 w-28" value={counter} onChange={(e) => setCounter(e.target.value)} aria-label="Counter-offer amount" />
            <button className="btn btn-mustard btn-sm" disabled={busy}>Counter</button>
          </form>
        </div>
      ) : (
        <Link className="btn btn-ghost btn-sm self-center" to={`/messages?c=${o.conversation_id}`}>Conversation</Link>
      )}
    </li>
  );
}

export default function SellerOffers() {
  const [offers, setOffers] = useState(null);
  const load = () => api.get('/offers?as=seller').then((d) => setOffers(d.offers));
  useEffect(() => { load(); }, []);
  useSocketEvent('offer:update', load);

  return (
    <div>
      <PageHeader title="Dor-Dam offers">
        Offers between your floor and auto-accept price land here. Everything else, the assistant answered for you.
      </PageHeader>
      <SellerNav />
      {!offers ? <Spinner /> : !offers.length ? <Empty title="No offers yet">Turn on Dor-Dam for a product to start receiving offers.</Empty> : (
        <ul className="flex flex-col gap-3">{offers.map((o) => <OfferRow key={o.id} o={o} onDone={load} />)}</ul>
      )}
    </div>
  );
}
