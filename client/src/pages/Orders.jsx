import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { taka, shortDate } from '../lib/format';
import { useSocketEvent } from '../context/RealtimeContext';
import { Spinner, Empty, PageHeader, StatusChip, ProductImage } from '../components/ui';

export default function Orders() {
  const [orders, setOrders] = useState(null);
  const load = () => api.get('/orders').then((d) => setOrders(d.orders));
  useEffect(() => { load(); }, []);
  useSocketEvent('order:update', load); // live status changes

  if (!orders) return <Spinner />;
  if (!orders.length) return <Empty title="No orders yet" action={<Link className="btn btn-primary" to="/shop">Find something handmade</Link>}>When you buy something, you can follow it from the workshop to your door here.</Empty>;

  return (
    <div>
      <PageHeader title="My orders">Each workshop ships separately, so one checkout can become several orders.</PageHeader>
      <ul className="flex flex-col gap-3">
        {orders.map((o) => (
          <li key={o.id}>
            <Link to={`/orders/${o.code}`} className="tile flex flex-wrap items-center gap-4 p-4 hover:border-ink/40 sm:flex-nowrap">
              <div className="flex -space-x-3">
                {o.preview.map((it, i) => (
                  <div key={i} className="size-14 overflow-hidden rounded-xl border-2 border-white bg-mist"><ProductImage src={it.image_url} alt="" /></div>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="num font-semibold">{o.code}</p>
                <p className="truncate text-sm text-ink-2">{o.shop_name || o.seller_name}, placed {shortDate(o.created_at)}</p>
              </div>
              <StatusChip status={o.status} label={o.status_label} />
              <span className="num w-24 text-right font-bold">{taka(o.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
