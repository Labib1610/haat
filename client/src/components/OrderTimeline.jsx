// Order tracking timeline: shows every step and which ones are done.
import clsx from 'clsx';
import { Check, X } from 'lucide-react';
import { ORDER_STEPS, dateTime } from '../lib/format';

export default function OrderTimeline({ order }) {
  if (order.status === 'cancelled') {
    const ev = order.events.find((e) => e.status === 'cancelled');
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-sindoor-soft p-4 text-sindoor">
        <X size={18} aria-hidden="true" />
        <div><p className="font-semibold">Order cancelled</p><p className="text-sm">{ev?.note}, {dateTime(ev?.created_at)}</p></div>
      </div>
    );
  }
  const byStatus = Object.fromEntries(order.events.map((e) => [e.status, e]));
  const current = ORDER_STEPS.findIndex(([s]) => s === order.status);
  return (
    <ol className="relative flex flex-col gap-0">
      {ORDER_STEPS.map(([status, label], i) => {
        const done = i <= current;
        const ev = byStatus[status];
        return (
          <li key={status} className="relative flex gap-4 pb-6 last:pb-0">
            {i < ORDER_STEPS.length - 1 && (
              <span aria-hidden="true" className={clsx('absolute left-[13px] top-7 h-[calc(100%-1.5rem)] w-0.5',
                i < current ? 'bg-paddy' : 'border-l-2 border-dashed border-line')} />
            )}
            <span className={clsx('relative z-10 grid size-7 shrink-0 place-items-center rounded-full',
              done ? 'bg-paddy text-white' : 'border-2 border-line bg-white')}>
              {done && <Check size={15} aria-hidden="true" />}
            </span>
            <div className={clsx(!done && 'text-ink-3')}>
              <p className="font-semibold">{label}</p>
              {ev && ev.note !== label && <p className="text-sm text-ink-2">{ev.note}</p>}
              {ev && <p className="text-xs text-ink-3">{dateTime(ev.created_at)}</p>}
              {status === 'shipped' && done && order.tracking_number && (
                <p className="num mt-1 text-sm">Tracking: <span className="font-semibold">{order.tracking_number}</span></p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
