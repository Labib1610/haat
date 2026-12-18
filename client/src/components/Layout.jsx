import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { Search, ShoppingBag, MessageCircle, Menu, X, User, LogOut, Store, Shield, Package, Handshake, Bell, Heart, Rss } from 'lucide-react';
import { relative } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useRealtime } from '../context/RealtimeContext';
import { Logo } from './ui';

function Badge({ n }) {
  if (!n) return null;
  return (
    <span className="num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-sindoor px-1 text-[11px] font-bold text-white">
      {n > 99 ? '99+' : n}
    </span>
  );
}

function SearchBox({ className, onDone }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [q, setQ] = useState(new URLSearchParams(location.search).get('q') || '');
  return (
    <form role="search" className={clsx('relative', className)}
      onSubmit={(e) => { e.preventDefault(); navigate(`/shop${q ? `?q=${encodeURIComponent(q)}` : ''}`); onDone?.(); }}>
      <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
      <input className="input h-11 rounded-full pl-10" placeholder="Search kantha, jamdani, honey…" value={q}
        onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
    </form>
  );
}

function useOutsideClose(ref, close) {
  useEffect(() => {
    const fn = (e) => { if (!ref.current?.contains(e.target)) close(); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [ref, close]);
}

function NotificationBell() {
  const { notes, markAllRead } = useRealtime();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useOutsideClose(ref, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button className="relative grid size-11 place-items-center rounded-full hover:bg-white" onClick={() => setOpen((o) => !o)}
        aria-expanded={open} aria-label={`Notifications, ${notes.unread} unread`}>
        <Bell size={21} aria-hidden="true" /><Badge n={notes.unread} />
      </button>
      {open && (
        <div className="tile-sm lift animate-pop absolute right-0 top-13 z-50 w-[min(92vw,360px)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-semibold">Notifications</p>
            {notes.unread > 0 && <button className="text-sm font-semibold text-ink-2 hover:text-ink" onClick={markAllRead}>Mark all read</button>}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {notes.items.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-2">Nothing yet. Follow a workshop to hear about new pieces.</li>}
            {notes.items.map((n) => (
              <li key={n.id}>
                <button className={clsx('flex w-full gap-3 px-4 py-3 text-left hover:bg-mist', !n.read_at && 'bg-mustard-soft/60')}
                  onClick={() => { setOpen(false); if (n.link) navigate(n.link); }}>
                  <span className={clsx('mt-1.5 size-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-sindoor')} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug">{n.title}</span>
                    {n.body && <span className="block text-sm text-ink-2">{n.body}</span>}
                    <span className="text-xs text-ink-3">{relative(n.created_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useOutsideClose(ref, () => setOpen(false));
  const item = 'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-mist';
  return (
    <div className="relative" ref={ref}>
      <button className="grid size-11 place-items-center rounded-full bg-ink font-display text-lg font-bold text-white"
        onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Account menu">
        {user.name[0]}
      </button>
      {open && (
        <div className="tile-sm lift animate-pop absolute right-0 top-13 z-50 w-60 p-2" onClick={() => setOpen(false)}>
          <div className="px-3 py-2">
            <p className="font-semibold">{user.name}</p>
            <p className="truncate text-xs text-ink-3">{user.email}</p>
          </div>
          <Link className={item} to="/account"><User size={16} aria-hidden="true" /> Account</Link>
          <Link className={item} to="/orders"><Package size={16} aria-hidden="true" /> My orders</Link>
          <Link className={item} to="/deals"><Handshake size={16} aria-hidden="true" /> Deals and groups</Link>
          <Link className={item} to="/saved"><Heart size={16} aria-hidden="true" /> Saved items</Link>
          <Link className={item} to="/following"><Rss size={16} aria-hidden="true" /> Following</Link>
          {(user.role === 'seller' || user.role === 'admin') && (
            <Link className={item} to="/seller"><Store size={16} aria-hidden="true" /> Seller workspace</Link>
          )}
          {user.role === 'admin' && <Link className={item} to="/admin"><Shield size={16} aria-hidden="true" /> Admin</Link>}
          <button className={clsx(item, 'w-full text-sindoor')}
            onClick={async () => { await logout(); navigate('/'); }}>
            <LogOut size={16} aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user } = useAuth();
  const { cart } = useCart();
  const { unread } = useRealtime();
  const [menu, setMenu] = useState(false);
  const location = useLocation();
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [location.pathname]);

  const link = ({ isActive }) => clsx('rounded-full px-4 py-2 text-sm font-semibold', isActive ? 'bg-ink text-white' : 'hover:bg-white');

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-mist/85 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="ml-4 hidden items-center gap-1 xl:flex" aria-label="Main">
            <NavLink to="/shop" className={link} end>Shop</NavLink>
            <NavLink to="/shop?dordam=1" className={() => link({ isActive: location.search.includes('dordam') })}>Haggle-friendly</NavLink>
            <NavLink to="/shop?together=1" className={() => link({ isActive: location.search.includes('together') })}>Buy together</NavLink>
            {user?.role !== 'customer' && user && <NavLink to="/seller" className={link}>Sell</NavLink>}
          </nav>
          <SearchBox className="ml-auto hidden w-full max-w-sm md:block" />
          <div className="ml-auto flex items-center gap-2 md:ml-2">
            {user ? (
              <>
                <NotificationBell />
                <Link to="/messages" className="relative grid size-11 place-items-center rounded-full hover:bg-white" aria-label={`Messages, ${unread} unread`}>
                  <MessageCircle size={21} aria-hidden="true" /><Badge n={unread} />
                </Link>
                <Link to="/cart" className="relative grid size-11 place-items-center rounded-full hover:bg-white" aria-label={`Cart, ${cart.count} items`}>
                  <ShoppingBag size={21} aria-hidden="true" /><Badge n={cart.count} />
                </Link>
                <AccountMenu />
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm hidden sm:inline-flex">Log in</Link>
                <Link to="/register" className="btn btn-primary btn-sm">Create account</Link>
              </>
            )}
            <button className="grid size-11 place-items-center rounded-full hover:bg-white xl:hidden" onClick={() => setMenu((m) => !m)}
              aria-label="Toggle menu" aria-expanded={menu}>
              {menu ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>
        {menu && (
          <div className="animate-pop border-t border-line/70 px-4 pb-4 pt-3 xl:hidden">
            <SearchBox className="mb-3 md:hidden" onDone={() => setMenu(false)} />
            <nav className="flex flex-wrap gap-2" aria-label="Mobile">
              <NavLink to="/shop" className={link} end>Shop</NavLink>
              <NavLink to="/shop?dordam=1" className={link}>Haggle-friendly</NavLink>
              <NavLink to="/shop?together=1" className={link}>Buy together</NavLink>
              {user && <NavLink to="/orders" className={link}>Orders</NavLink>}
              {user && <NavLink to="/saved" className={link}>Saved</NavLink>}
              {user && <NavLink to="/following" className={link}>Following</NavLink>}
              {user && user.role !== 'customer' && <NavLink to="/seller" className={link}>Seller workspace</NavLink>}
              {!user && <NavLink to="/login" className={link}>Log in</NavLink>}
            </nav>
          </div>
        )}
      </header>

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <footer className="mt-10 border-t border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm text-sm text-ink-2">
              Handmade goods straight from Bangladeshi artisans. Ask the maker, haggle a fair price, and track every parcel home.
            </p>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-semibold">Shop</p>
            <ul className="space-y-1.5 text-ink-2">
              <li><Link to="/shop?category=nakshi-kantha" className="hover:text-ink">Nakshi Kantha</Link></li>
              <li><Link to="/shop?category=jamdani-sarees" className="hover:text-ink">Jamdani & Sarees</Link></li>
              <li><Link to="/shop?dordam=1" className="hover:text-ink">Items open to Dor-Dam</Link></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-semibold">Help</p>
            <ul className="space-y-1.5 text-ink-2">
              <li><Link to="/messages?support=1" className="hover:text-ink">Chat with support</Link></li>
              <li><Link to="/orders" className="hover:text-ink">Track an order</Link></li>
              <li><Link to="/register?seller=1" className="hover:text-ink">Open a shop</Link></li>
            </ul>
          </div>
        </div>
        <p className="border-t border-line py-4 text-center text-xs text-ink-3">Haat is a course project. Payments run in demo or Stripe test mode.</p>
      </footer>
    </div>
  );
}
