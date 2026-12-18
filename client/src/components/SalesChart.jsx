// 14-day revenue bars: one series, thin rounded bars, hover tooltip, screen-reader table.
import { useMemo, useState } from 'react';
import { taka } from '../lib/format';

export default function SalesChart({ data }) {
  const [hover, setHover] = useState(null);
  const days = useMemo(() => {
    const map = Object.fromEntries(data.map((d) => [d.day, d]));
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * 86400_000).toISOString().slice(0, 10);
      return { day: d, total: map[d]?.total || 0, orders: map[d]?.orders || 0 };
    });
  }, [data]);
  const max = Math.max(1, ...days.map((d) => d.total));
  const label = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  return (
    <figure>
      <div className="relative flex h-44 items-end gap-1.5 border-b border-line" onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => (
          <div key={d.day} className="relative flex h-full flex-1 items-end justify-center" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}
            aria-label={`${label(d.day)}: ${taka(d.total)}, ${d.orders} orders`}>
            <div className="w-full max-w-7 rounded-t-[4px] bg-ink transition-opacity" style={{ height: `${Math.max(d.total ? 3 : 0, (d.total / max) * 100)}%`, opacity: hover == null || hover === i ? 1 : 0.35 }} />
            {hover === i && (
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-xl bg-ink px-3 py-2 text-xs text-white shadow-lg">
                <p className="font-semibold">{label(d.day)}</p>
                <p className="num">{taka(d.total)}, {d.orders} {d.orders === 1 ? 'order' : 'orders'}</p>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-ink-3"><span>{label(days[0].day)}</span><span>Today</span></div>
      <table className="sr-only">
        <caption>Paid revenue per day, last 14 days</caption>
        <thead><tr><th>Day</th><th>Revenue</th><th>Orders</th></tr></thead>
        <tbody>{days.map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.total}</td><td>{d.orders}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
