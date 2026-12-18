// Incoming orders for the seller (all orders for admins), with status controls.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { api } from '../../lib/api';
import { taka, shortDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../context/RealtimeContext';
import SellerNav from '../../components/SellerNav';
import { Spinner, PageHeader, Empty, StatusChip } from '../../components/ui';

const NEXT = { paid: ['processing', 'Start packing'], processing: ['shipped', 'Mark shipped'], shipped: ['out_for_delivery', 'Out for delivery'], out_for_delivery: ['delivered', 'Mark delivered'] };
const FILTERS = [['open', 'To do'], ['all', 'All'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];

export default function SellerOrders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState(null);
  const [filter, setFilter] = useState('open');
  const load = () => api.get('/seller/orders').then((d) => setOrders(d.orders));
  useEffect(() => { load(); }, []);
  useSocketEvent('order:update', load);

  const advance = async (o) => {
    const [status] = NEXT[o.status];
    let tracking_number;
    if (status === 'shipped') {
      tracking_number = window.prompt('Courier tracking number (optional)') || undefined;
    }
    try { await api.patch(`/orders/${o.id}/status`, { status, tracking_number }); toast.success('Order updated'); load(); }
    catch (e) { toast.error(e.message); }
  };

  const shown = orders?.filter((o) => (filter === 'all' ? true : filter === 'open' ? ['paid', 'processing', 'shipped', 'out_for_delivery'].includes(o.status) : o.status === filter));

  return (
    <div>
      <PageHeader title="Orders">Move each order along as you pack and ship it. The buyer sees every step instantly.</PageHeader>
      <SellerNav />
      <div className="mb-4 flex gap-2">
        {FILTERS.map(([v, l]) => (
          <button key={v} className={clsx('chip border', filter === v ? 'border-ink bg-ink text-white' : 'border-line bg-white')} onClick={() => setFilter(v)}>{l}</button>
        ))}
      </div>
      {!orders ? <Spinner /> : !shown.length ? <Empty title="Nothing here">New paid orders will appear here the moment they come in.</Empty> : (
        <ul className="flex flex-col gap-3">
          {shown.map((o) => (
            <li key={o.id} className="tile flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-40 flex-1">
                <Link to={`/orders/${o.code}`} className="num font-semibold hover:underline">{o.code}</Link>
                <p className="text-sm text-ink-2">{o.buyer_name}, {o.ship_city}{user.role === 'admin' ? `, from ${o.shop_name}` : ''}</p>
                <p className="text-xs text-ink-3">{shortDate(o.created_at)}, {o.item_count} {o.item_count === 1 ? 'item' : 'items'}</p>
              </div>
              <StatusChip status={o.status} label={o.status_label} />
              <span className="num w-24 text-right font-bold">{taka(o.total)}</span>
              <div className="flex w-full gap-2 sm:w-auto">
                {NEXT[o.status] && <button className="btn btn-primary btn-sm" onClick={() => advance(o)}>{NEXT[o.status][1]}</button>}
                <Link to={`/orders/${o.code}`} className="btn btn-ghost btn-sm">Details</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
