// Dor-Dam (দরদাম) panel on the product page: the headline feature's main UI.
// Buyer proposes a price → engine auto-accepts / auto-counters / waits for seller.
// Updates arrive live over Socket.io ("offer:update").
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Handshake, Timer, MessageCircle } from 'lucide-react';
import { api } from '../lib/api';
import { taka, timeLeft } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useSocketEvent } from '../context/RealtimeContext';
import { OfferChip } from './ui';

const round10 = (n) => Math.max(10, Math.round(n / 10) * 10);

export default function DorDamPanel({ product, initialOffer }) {
  const { user, config } = useAuth();
  const { addDeal } = useCart();
  const navigate = useNavigate();
  const [offer, setOffer] = useState(initialOffer);
  const [amount, setAmount] = useState(round10(product.price * 0.85));
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => setOffer(initialOffer), [initialOffer]);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);

  useSocketEvent('offer:update', ({ offer: o }) => {
    if (o.product_id === product.id && o.buyer_id === user?.id) setOffer(o);
  });

  const min = round10(product.price * 0.4);
  const max = product.price - 10;
  const pct = Math.round((1 - amount / product.price) * 100);
  // A closed negotiation (declined, withdrawn, expired, bought) lets the buyer start fresh.
  const closed = offer && ['rejected', 'cancelled', 'expired', 'used'].includes(offer.status);
  const roundsLeft = closed ? config.maxOfferRounds : (offer?.max_rounds ?? config.maxOfferRounds) - (offer?.rounds ?? 0);
  const canOffer = !offer || closed || (offer.status === 'countered' && roundsLeft > 0);
  const quick = useMemo(() => [5, 10, 15].map((p) => round10(product.price * (1 - p / 100))), [product.price]);

  const act = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); if (r?.offer) setOffer(r.offer); if (ok) toast.success(ok); }
    catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  const send = () => act(() => api.post('/offers', { productId: product.id, amount: Number(amount), quantity: qty }));

  if (!user) {
    return (
      <section className="stitch rounded-[var(--radius-tile-sm)] bg-mustard-soft p-5">
        <Heading />
        <p className="mt-2 text-sm text-ink-2">This maker is open to haggling. Log in to propose your price.</p>
        <Link to={`/login?next=/product/${product.slug}`} className="btn btn-primary mt-4 w-full">Log in to make an offer</Link>
      </section>
    );
  }
  if (user.id === product.seller_id) {
    return (
      <section className="stitch rounded-[var(--radius-tile-sm)] bg-mustard-soft p-5 text-sm">
        <Heading />
        <p className="mt-2 text-ink-2">
          {product.dordam_mode === 'manual'
            ? 'You answer every offer on this item yourself. You can also send buyers a special price from Messages.'
            : `Your floor is ${taka(product.floor_price ?? 0)} and offers from ${taka(product.auto_accept_price ?? product.price)} are accepted automatically.`}
        </p>
        <Link to="/seller/offers" className="btn btn-ghost btn-sm mt-3 bg-white">Open offer inbox</Link>
      </section>
    );
  }

  return (
    <section className="stitch rounded-[var(--radius-tile-sm)] bg-mustard-soft p-5" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <Heading manual={product.dordam_mode === 'manual'} />
        {offer && <OfferChip status={offer.status} />}
      </div>

      {offer?.status === 'accepted' && (
        <div className="animate-pop mt-4 rounded-2xl bg-white p-4">
          <p className="text-sm text-ink-2">You and {product.shop_name} agreed on</p>
          <p className="num mt-1 text-4xl font-bold text-paddy">{taka(offer.amount)}<span className="ml-2 text-base font-medium text-ink-3">each × {offer.quantity}</span></p>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-2"><Timer size={15} aria-hidden="true" /> Price held for you, {timeLeft(offer.expires_at)}</p>
          <button className="btn btn-primary mt-4 w-full" disabled={busy}
            onClick={async () => { if (await addDeal(offer.id)) navigate('/cart'); }}>
            Add to cart at {taka(offer.amount)}
          </button>
        </div>
      )}

      {offer?.status === 'pending' && (
        <div className="mt-4 rounded-2xl bg-white p-4">
          <p className="text-sm text-ink-2">Your offer</p>
          <p className="num text-3xl font-bold">{taka(offer.amount)}</p>
          <p className="mt-1 text-sm text-ink-2">
            {product.dordam_mode === 'manual' ? `${product.shop_name} answers every offer personally.` : `${product.shop_name} can accept, counter or decline.`} You'll see their answer here instantly.
          </p>
          <button className="btn btn-ghost btn-sm mt-3" disabled={busy}
            onClick={() => act(() => api.post(`/offers/${offer.id}/reply`, { action: 'cancel' }), 'Offer withdrawn')}>Withdraw offer</button>
        </div>
      )}

      {offer?.status === 'countered' && (
        <div className="animate-pop mt-4 rounded-2xl bg-white p-4">
          <p className="text-sm text-ink-2">
            {offer.decided_by === 'auto' ? 'Your offer was below what the maker accepts. Their counter-offer is'
              : offer.rounds === 0 ? `${product.shop_name} offered you a special price of` : `${product.shop_name} counters with`}
          </p>
          <p className="num text-4xl font-bold">{taka(offer.amount)}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button className="btn btn-primary" disabled={busy}
              onClick={() => act(() => api.post(`/offers/${offer.id}/reply`, { action: 'accept' }))}>Accept {taka(offer.amount)}</button>
            <button className="btn btn-ghost bg-white" disabled={busy}
              onClick={() => act(() => api.post(`/offers/${offer.id}/reply`, { action: 'decline' }))}>Decline</button>
          </div>
          <p className="mt-3 text-xs text-ink-3">{roundsLeft > 0 ? `Or try another price below. ${roundsLeft} of ${offer.max_rounds} offers left.` : 'You have used all your offers on this item.'}</p>
        </div>
      )}

      {canOffer && product.stock > 0 && (
        <div className="mt-4">
          <label className="flex items-end justify-between gap-3" htmlFor="offer-amount">
            <span className="text-sm text-ink-2">Your price per item</span>
            <span className="num text-sm font-semibold text-sindoor">{pct > 0 ? `${pct}% below list` : ''}</span>
          </label>
          <div className="mt-1 flex items-center gap-2 rounded-2xl bg-white px-4 py-2">
            <span className="num text-2xl font-bold text-ink-3">৳</span>
            <input id="offer-amount" type="number" inputMode="numeric" className="num w-full bg-transparent text-3xl font-bold outline-none"
              value={amount} min={1} max={max} onChange={(e) => setAmount(e.target.value === '' ? '' : Math.min(max, Number(e.target.value)))} />
          </div>
          <input type="range" className="mt-3 w-full accent-ink" min={min} max={max} step={10} value={amount || min}
            onChange={(e) => setAmount(Number(e.target.value))} aria-label="Offer amount slider" />
          <div className="mt-2 flex flex-wrap gap-2">
            {quick.map((v, i) => (
              <button key={v} type="button" className="chip border border-ink/15 bg-white hover:border-ink" onClick={() => setAmount(v)}>
                {taka(v)} ({[5, 10, 15][i]}% off)
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-2">
            <label className="sr-only" htmlFor="offer-qty">Quantity</label>
            <select id="offer-qty" className="input h-11 w-20 bg-white" value={qty} onChange={(e) => setQty(Number(e.target.value))}>
              {Array.from({ length: Math.min(5, product.stock) }, (_, i) => <option key={i + 1} value={i + 1}>× {i + 1}</option>)}
            </select>
            <button className="btn btn-primary flex-1" disabled={busy || !amount || amount >= product.price} onClick={send}>
              <Handshake size={17} aria-hidden="true" /> Send offer of {taka(amount || 0)}
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-3">
            You have {roundsLeft} offer{roundsLeft === 1 ? '' : 's'} left on this item. An agreed price is held in your cart for {config.dealHoldHours} hours.
          </p>
        </div>
      )}

      {offer && (
        <Link to={`/messages?c=${offer.conversation_id}`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline">
          <MessageCircle size={15} aria-hidden="true" /> See the conversation
        </Link>
      )}
    </section>
  );
}

function Heading({ manual }) {
  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold"><Handshake size={20} aria-hidden="true" /> Dor-Dam <span className="font-medium text-ink-3">দরদাম</span></h2>
      <p className="text-sm text-ink-2">{manual ? 'Name your price. The maker replies in person.' : 'Name your price. The maker answers live.'}</p>
    </div>
  );
}
