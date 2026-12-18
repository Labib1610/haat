import { NavLink } from 'react-router-dom';
import clsx from 'clsx';

const TABS = [
  ['/seller', 'Overview'],
  ['/seller/products', 'Products'],
  ['/seller/orders', 'Orders'],
  ['/seller/offers', 'Dor-Dam offers'],
  ['/messages', 'Messages'],
];

export default function SellerNav({ badge = {} }) {
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto rounded-full bg-white p-1" aria-label="Seller workspace">
      {TABS.map(([to, label]) => (
        <NavLink key={to} to={to} end
          className={({ isActive }) => clsx('flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold', isActive ? 'bg-ink text-white' : 'hover:bg-mist')}>
          {label}
          {badge[to] > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-mustard px-1 text-[11px] text-ink">{badge[to]}</span>}
        </NavLink>
      ))}
    </nav>
  );
}
