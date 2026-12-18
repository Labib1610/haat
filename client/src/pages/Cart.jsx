import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, Handshake, Timer } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { taka, timeLeft } from '../lib/format';
import { Empty, PageHeader, ProductImage } from '../components/ui';

export default function Cart() {
  const { cart, update, remove } = useCart();
  const navigate = useNavigate();

  if (!cart.items.length) {
    return (
      <Empty title="Your cart is empty" action={<Link to="/shop" className="btn btn-primary">Start browsing</Link>}>
        Items you add, and any Dor-Dam deals you strike, will wait for you here.
      </Empty>
    );
  }

  return (
    <div>
      <PageHeader title="Your cart">Items ship separately from each workshop, so delivery is charged per shop.</PageHeader>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          {cart.sellers.map((g) => (
            <section key={g.seller_id} className="tile p-5">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-xl font-bold">{g.shop_name}</h2>
                <span className="text-sm text-ink-2">
                  {g.shipping === 0 ? 'Free delivery' : `${taka(g.shipping)} delivery. Free over ${taka(cart.free_shipping_over)}`}
                </span>
              </div>
              <ul className="divide-y divide-line">
                {g.items.map((it) => (
                  <li key={it.id} className="flex gap-4 py-4 first:pt-1 last:pb-1">
                    <Link to={`/product/${it.slug}`} className="size-24 shrink-0 overflow-hidden rounded-2xl bg-mist">
                      <ProductImage src={it.image_url} alt={it.title} />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        <Link to={`/product/${it.slug}`} className="font-semibold leading-snug hover:underline">{it.title}</Link>
                        <span className="num shrink-0 font-bold">{taka(it.line_total)}</span>
                      </div>
                      {it.deal && (
                        <p className="stitch inline-flex w-fit items-center gap-2 rounded-full bg-mustard-soft px-3 py-1 text-xs font-semibold">
                          <Handshake size={13} aria-hidden="true" /> Dor-Dam price {taka(it.unit_price)}
                          <span className="text-ink-3 line-through">{taka(it.list_price)}</span>
                          <span className="inline-flex items-center gap-1 font-normal text-ink-2"><Timer size={12} aria-hidden="true" />{timeLeft(it.deal.expires_at)}</span>
                        </p>
                      )}
                      {it.problems.map((pr) => <p key={pr} className="text-sm font-semibold text-sindoor">{pr}</p>)}
                      <div className="mt-auto flex items-center justify-between">
                        {it.deal ? <span className="num text-sm text-ink-2">Quantity {it.quantity} (fixed by deal)</span> : (
                          <div className="flex h-9 items-center rounded-full bg-mist">
                            <button className="grid size-9 place-items-center" disabled={it.quantity <= 1} onClick={() => update(it.id, it.quantity - 1)} aria-label="Decrease quantity"><Minus size={14} /></button>
                            <span className="num w-7 text-center text-sm font-semibold">{it.quantity}</span>
                            <button className="grid size-9 place-items-center" disabled={it.quantity >= it.stock} onClick={() => update(it.id, it.quantity + 1)} aria-label="Increase quantity"><Plus size={14} /></button>
                          </div>
                        )}
                        <button className="inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-sindoor" onClick={() => remove(it.id)}>
                          <Trash2 size={15} aria-hidden="true" /> Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="tile lift flex flex-col gap-3 self-start p-6 lg:sticky lg:top-24">
          <h2 className="text-xl font-bold">Summary</h2>
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between"><dt className="text-ink-2">Items ({cart.count})</dt><dd className="num">{taka(cart.subtotal + cart.savings)}</dd></div>
            {cart.savings > 0 && <div className="flex justify-between text-paddy"><dt>Dor-Dam savings</dt><dd className="num">−{taka(cart.savings)}</dd></div>}
            <div className="flex justify-between"><dt className="text-ink-2">Delivery</dt><dd className="num">{cart.shipping ? taka(cart.shipping) : 'Free'}</dd></div>
            <div className="mt-2 flex justify-between border-t border-line pt-3 text-lg font-bold"><dt>Total</dt><dd className="num">{taka(cart.total)}</dd></div>
          </dl>
          <button className="btn btn-primary mt-2 h-12" disabled={!cart.can_checkout} onClick={() => navigate('/checkout')}>Continue to checkout</button>
          {!cart.can_checkout && <p className="text-sm text-sindoor">Fix the items marked in red to continue.</p>}
        </aside>
      </div>
    </div>
  );
}
