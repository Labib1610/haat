// /checkout/success and /checkout/cancelled (also the Stripe return URLs)
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { taka } from '../lib/format';
import { useCart } from '../context/CartContext';
import { Spinner, Empty, StatusChip } from '../components/ui';

export default function CheckoutResult() {
  const { result } = useParams();
  const [params] = useSearchParams();
  const { refresh } = useCart();
  const [checkout, setCheckout] = useState(null);
  const [error, setError] = useState(null);
  const id = params.get('checkout');

  useEffect(() => {
    if (!id) return setError('Missing checkout reference.');
    (async () => {
      try {
        if (result === 'cancelled') {
          await api.post(`/checkout/${id}/cancel`);
          refresh();
          return setCheckout({ cancelled: true });
        }
        const sessionId = params.get('session_id');
        if (sessionId) await api.post(`/checkout/${id}/confirm`, { session_id: sessionId });
        setCheckout((await api.get(`/checkout/${id}`)).checkout);
      } catch (e) { setError(e.message); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, result]);

  if (error) return <Empty title="Something went wrong with this payment">{error}</Empty>;
  if (!checkout) return <Spinner label="Confirming payment" />;
  if (checkout.cancelled) {
    return <Empty title="Payment cancelled" action={<Link to="/cart" className="btn btn-primary">Back to cart</Link>}>Nothing was charged. Your items, and any Dor-Dam prices, are back in your cart.</Empty>;
  }
  if (checkout.status !== 'paid') {
    return <Empty title="Payment not completed" action={<Link to="/cart" className="btn btn-primary">Back to cart</Link>}>We haven't received the payment for this order yet.</Empty>;
  }
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <section className="tile lift flex flex-col items-center gap-3 p-10 text-center">
        <CheckCircle2 size={52} className="text-paddy" aria-hidden="true" />
        <h1 className="text-4xl font-bold">Order placed</h1>
        <p className="text-ink-2">You paid {taka(checkout.total)} and we've told the {checkout.orders.length === 1 ? 'workshop' : `${checkout.orders.length} workshops`}. You'll see each step here as they pack and ship.</p>
      </section>
      {checkout.orders.map((o) => (
        <Link key={o.id} to={`/orders/${o.code}`} className="tile flex items-center justify-between gap-4 p-5 hover:border-ink/40">
          <div>
            <p className="num font-semibold">{o.code}</p>
            <p className="text-sm text-ink-2">{o.shop_name}, {o.items.length} {o.items.length === 1 ? 'item' : 'items'}</p>
          </div>
          <div className="flex items-center gap-3"><StatusChip status={o.status} label={o.status_label} /><span className="num font-bold">{taka(o.total)}</span></div>
        </Link>
      ))}
      <Link to="/shop" className="btn btn-ghost self-center">Keep shopping</Link>
    </div>
  );
}
