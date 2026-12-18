// Checkout: shipping details → payment (demo card gateway or Stripe Checkout).
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { CreditCard, Lock, ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { taka } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { PageHeader } from '../components/ui';

const formatCard = (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
const formatExpiry = (v) => v.replace(/\D/g, '').slice(0, 4).replace(/^(\d{2})(\d)/, '$1/$2');

export default function Checkout() {
  const { user, config } = useAuth();
  const { cart, refresh } = useCart();
  const navigate = useNavigate();
  const [step, setStep] = useState('details');
  const [checkout, setCheckout] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: user.name, phone: user.phone || '', address: user.address || '', city: user.city || '', postal_code: user.postal_code || '', note: '',
    method: 'demo',
  });
  const [card, setCard] = useState({ card_number: '', expiry: '', cvc: '', holder: user.name });

  if (!cart.items.length && step === 'details') return <Navigate to="/cart" replace />;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const placeOrder = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/checkout', form);
      if (res.method === 'stripe') { window.location.href = res.redirectUrl; return; }
      setCheckout(res);
      setStep('pay');
      refresh();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  const pay = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/checkout/${checkout.checkoutId}/pay-demo`, card);
      navigate(`/checkout/success?checkout=${checkout.checkoutId}`, { replace: true });
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  const total = checkout?.total ?? cart.total;

  return (
    <div>
      <PageHeader title="Checkout" />
      <ol className="mb-6 flex gap-2 text-sm" aria-label="Checkout steps">
        {[['details', '1. Delivery'], ['pay', '2. Payment']].map(([s, l]) => (
          <li key={s} className={clsx('chip', step === s ? 'bg-ink text-white' : 'bg-white text-ink-3')}>{l}</li>
        ))}
      </ol>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        {step === 'details' ? (
          <form className="tile flex flex-col gap-5 p-6 sm:p-7" onSubmit={placeOrder}>
            <h2 className="text-xl font-bold">Where should we deliver?</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="field"><span>Full name</span><input className="input" required value={form.name} onChange={set('name')} autoComplete="name" /></label>
              <label className="field"><span>Phone</span><input className="input" required value={form.phone} onChange={set('phone')} placeholder="01XXX-XXXXXX" autoComplete="tel" /></label>
              <label className="field sm:col-span-2"><span>Address</span><input className="input" required value={form.address} onChange={set('address')} placeholder="House, road, area" autoComplete="street-address" /></label>
              <label className="field"><span>City</span><input className="input" required value={form.city} onChange={set('city')} autoComplete="address-level2" /></label>
              <label className="field"><span>Postal code <span className="font-normal text-ink-3">(optional)</span></span><input className="input" value={form.postal_code} onChange={set('postal_code')} autoComplete="postal-code" /></label>
              <label className="field sm:col-span-2"><span>Note for the maker <span className="font-normal text-ink-3">(optional)</span></span><input className="input" value={form.note} onChange={set('note')} placeholder="Gift wrap, delivery time…" /></label>
            </div>

            <fieldset>
              <legend className="mb-2 text-xl font-bold">How would you like to pay?</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {config.paymentMethods.map((m) => (
                  <label key={m} className={clsx('flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4', form.method === m ? 'border-ink bg-mist' : 'border-line')}>
                    <input type="radio" name="method" value={m} checked={form.method === m} onChange={set('method')} className="mt-1 accent-ink" />
                    <span>
                      <span className="flex items-center gap-2 font-semibold">
                        {m === 'demo' ? <><CreditCard size={16} aria-hidden="true" /> Card (demo gateway)</> : <><ExternalLink size={16} aria-hidden="true" /> Stripe Checkout</>}
                      </span>
                      <span className="mt-1 block text-sm text-ink-2">
                        {m === 'demo' ? 'Simulated card payment. No real money moves.' : 'Secure hosted payment page (test mode).'}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <button className="btn btn-primary h-12 self-start px-8" disabled={busy}>
              {form.method === 'stripe' ? 'Continue to Stripe' : 'Continue to payment'}
            </button>
          </form>
        ) : (
          <form className="tile flex flex-col gap-5 p-6 sm:p-7" onSubmit={pay}>
            <div>
              <h2 className="text-xl font-bold">Pay {taka(total)}</h2>
              <p className="mt-1 text-sm text-ink-2">
                Your order is reserved. Test cards: <span className="num font-semibold">4242 4242 4242 4242</span> is approved,{' '}
                <span className="num font-semibold">4000 0000 0000 0002</span> is declined. Use any future expiry and any CVC.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="field sm:col-span-2"><span>Card number</span>
                <input className="input num tracking-wider" required inputMode="numeric" placeholder="4242 4242 4242 4242" autoComplete="cc-number"
                  value={card.card_number} onChange={(e) => setCard((c) => ({ ...c, card_number: formatCard(e.target.value) }))} />
              </label>
              <label className="field"><span>Expiry</span>
                <input className="input num" required placeholder="MM/YY" autoComplete="cc-exp" value={card.expiry}
                  onChange={(e) => setCard((c) => ({ ...c, expiry: formatExpiry(e.target.value) }))} />
              </label>
              <label className="field"><span>CVC</span>
                <input className="input num" required inputMode="numeric" maxLength={4} placeholder="123" autoComplete="cc-csc" value={card.cvc}
                  onChange={(e) => setCard((c) => ({ ...c, cvc: e.target.value.replace(/\D/g, '') }))} />
              </label>
              <label className="field sm:col-span-2"><span>Name on card</span>
                <input className="input" value={card.holder} onChange={(e) => setCard((c) => ({ ...c, holder: e.target.value }))} autoComplete="cc-name" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn btn-primary h-12 px-8" disabled={busy}><Lock size={16} aria-hidden="true" /> Pay {taka(total)}</button>
              <Link to={`/checkout/cancelled?checkout=${checkout.checkoutId}`} className="text-sm text-ink-3 hover:text-ink">Cancel and return to cart</Link>
            </div>
          </form>
        )}

        <aside className="tile flex flex-col gap-3 self-start p-6">
          <h2 className="text-xl font-bold">Order summary</h2>
          {step === 'details' ? (
            <>
              <ul className="flex flex-col gap-2 text-sm">
                {cart.items.map((it) => (
                  <li key={it.id} className="flex justify-between gap-3">
                    <span className="text-ink-2">{it.quantity} × {it.title}</span><span className="num shrink-0">{taka(it.line_total)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between border-t border-line pt-3 text-sm"><span className="text-ink-2">Delivery ({cart.sellers.length} {cart.sellers.length === 1 ? 'shop' : 'shops'})</span><span className="num">{cart.shipping ? taka(cart.shipping) : 'Free'}</span></div>
              {cart.savings > 0 && <div className="flex justify-between text-sm text-paddy"><span>Dor-Dam savings</span><span className="num">−{taka(cart.savings)}</span></div>}
            </>
          ) : <p className="text-sm text-ink-2">Items are reserved for 60 minutes while you pay.</p>}
          <div className="flex justify-between border-t border-line pt-3 text-lg font-bold"><span>Total</span><span className="num">{taka(total)}</span></div>
          <p className="flex items-center gap-1.5 text-xs text-ink-3"><Lock size={12} aria-hidden="true" /> Sent over HTTPS. Card details never touch our database.</p>
        </aside>
      </div>
    </div>
  );
}
