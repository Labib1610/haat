import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MessageCircle, Printer } from 'lucide-react';
import { api } from '../lib/api';
import { taka, dateTime } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useSocketEvent } from '../context/RealtimeContext';
import OrderTimeline from '../components/OrderTimeline';
import { Spinner, Empty, StatusChip, ProductImage } from '../components/ui';

export default function OrderDetail() {
  const { code } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => api.get(`/orders/${code}`).then((d) => setOrder(d.order)).catch(setError), [code]);
  useEffect(() => { load(); }, [load]);
  useSocketEvent('order:update', ({ order: o }) => { if (o.code === code) setOrder(o); });

  if (error) return <Empty title="Order not found" action={<Link className="btn btn-primary" to="/orders">All orders</Link>} />;
  if (!order) return <Spinner />;
  const isBuyer = order.buyer_id === user.id;

  const cancel = async () => {
    if (!window.confirm('Cancel this order? Paid amounts are refunded to your card.')) return;
    try { setOrder((await api.patch(`/orders/${order.id}/status`, { status: 'cancelled', note: 'Cancelled by buyer' })).order); toast.success('Order cancelled'); }
    catch (e) { toast.error(e.message); }
  };
  const contact = async () => {
    const { conversation } = await api.post('/conversations', { sellerId: order.seller_id, body: `Hi! A question about order ${order.code}.` });
    navigate(`/messages?c=${conversation.id}`);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <section className="tile p-6 sm:p-7 lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-ink-3">Order</p>
            <h1 className="num text-3xl font-bold">{order.code}</h1>
            <p className="mt-1 text-sm text-ink-2">From {order.shop_name || order.seller_name}, placed {dateTime(order.created_at)}</p>
          </div>
          <div className="flex items-center gap-2">
            {order.payment_status === 'refunded' && <span className="chip bg-paddy-soft text-paddy">Refunded</span>}
            <StatusChip status={order.status} label={order.status_label} />
          </div>
        </div>
        <ul className="mt-6 divide-y divide-line">
          {order.items.map((it) => (
            <li key={it.id} className="flex gap-4 py-3">
              <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-mist"><ProductImage src={it.image_url} alt="" /></div>
              <div className="flex-1">
                <p className="font-semibold">{it.title}</p>
                <p className="num text-sm text-ink-2">{it.quantity} × {taka(it.unit_price)}
                  {it.unit_price < it.list_price && <span className="ml-2 text-paddy">Dor-Dam price (list {taka(it.list_price)})</span>}
                </p>
              </div>
              <span className="num font-semibold">{taka(it.unit_price * it.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-sm">
          <div className="flex justify-between"><dt className="text-ink-2">Subtotal</dt><dd className="num">{taka(order.subtotal)}</dd></div>
          {order.savings > 0 && <div className="flex justify-between text-paddy"><dt>Saved with Dor-Dam</dt><dd className="num">{taka(order.savings)}</dd></div>}
          <div className="flex justify-between"><dt className="text-ink-2">Delivery</dt><dd className="num">{order.shipping_fee ? taka(order.shipping_fee) : 'Free'}</dd></div>
          <div className="flex justify-between pt-1 text-lg font-bold"><dt>Total paid</dt><dd className="num">{taka(order.total)}</dd></div>
        </dl>
        <button className="no-print btn btn-ghost btn-sm mt-5" onClick={() => window.print()}><Printer size={15} aria-hidden="true" /> Print receipt</button>
      </section>

      <div className="flex flex-col gap-4 lg:col-span-5">
        <section className="tile lift p-6">
          <h2 className="mb-5 text-xl font-bold">Tracking</h2>
          <OrderTimeline order={order} />
        </section>
        <section className="tile p-6 text-sm">
          <h2 className="mb-2 text-xl font-bold">Delivering to</h2>
          <p className="font-semibold">{order.ship_name}</p>
          <p className="text-ink-2">{order.ship_address}, {order.ship_city} {order.ship_postal}</p>
          <p className="num text-ink-2">{order.ship_phone}</p>
          {order.note && <p className="mt-2 rounded-xl bg-mist p-3 text-ink-2">Note: {order.note}</p>}
          {isBuyer && (
            <div className="no-print mt-4 flex flex-wrap gap-2">
              <button className="btn btn-ghost btn-sm" onClick={contact}><MessageCircle size={15} aria-hidden="true" /> Message the workshop</button>
              {['paid', 'processing', 'pending_payment'].includes(order.status) && <button className="btn btn-danger btn-sm" onClick={cancel}>Cancel order</button>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
