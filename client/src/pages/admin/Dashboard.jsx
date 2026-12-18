// Admin: platform health, users (roles + suspension), shortcuts to orders/products/support.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import { taka, shortDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { Spinner, PageHeader } from '../../components/ui';

export default function AdminDashboard() {
  const { user: me } = useAuth();
  const [s, setS] = useState(null);
  const [users, setUsers] = useState(null);
  const [q, setQ] = useState('');

  const loadUsers = (query = '') => api.get(`/admin/users${query ? `?q=${encodeURIComponent(query)}` : ''}`).then((d) => setUsers(d.users));
  useEffect(() => { api.get('/admin/stats').then(setS); loadUsers(); }, []);

  const patch = async (u, body) => {
    try { const { user } = await api.patch(`/admin/users/${u.id}`, body); setUsers((us) => us.map((x) => (x.id === u.id ? user : x))); toast.success('User updated'); }
    catch (e) { toast.error(e.message); }
  };

  if (!s) return <Spinner />;
  const tiles = [
    ['Customers', s.customers], ['Sellers', s.sellers], ['Live products', s.products], ['Orders', s.orders],
  ];
  return (
    <div>
      <PageHeader title="Admin">Manage people and keep an eye on the marketplace.</PageHeader>
      <div className="grid gap-4 md:grid-cols-6 lg:grid-cols-12">
        <section className="rounded-[var(--radius-tile)] bg-ink p-7 text-white md:col-span-6 lg:col-span-5">
          <p className="text-white/70">Paid sales across Haat</p>
          <p className="num mt-1 text-5xl font-bold">{taka(s.gmv)}</p>
          <p className="mt-6 text-sm text-white/70">Buyers saved {taka(s.dordamSavings)} through Dor-Dam</p>
        </section>
        <section className="stitch rounded-[var(--radius-tile)] bg-mustard-soft p-6 md:col-span-3 lg:col-span-3">
          <p className="text-sm text-ink-2">Dor-Dam</p>
          <p className="num mt-1 text-4xl font-bold">{s.dealRate}%</p>
          <p className="text-sm text-ink-2">of {s.offers} offers ended in a deal</p>
        </section>
        <Link to="/messages" className="tile p-6 hover:border-ink/40 md:col-span-3 lg:col-span-4">
          <p className="text-sm text-ink-2">Support inbox</p>
          <p className="num mt-1 text-4xl font-bold">{s.openSupport}</p>
          <p className="text-sm text-ink-2">{s.openSupport === 1 ? 'conversation needs' : 'conversations need'} a reply</p>
        </Link>
        {tiles.map(([l, v]) => (
          <div key={l} className="tile p-5 md:col-span-3 lg:col-span-3"><p className="num text-3xl font-bold">{v}</p><p className="text-sm text-ink-2">{l}</p></div>
        ))}
        <div className="flex flex-wrap gap-2 md:col-span-6 lg:col-span-12">
          <Link to="/seller/orders" className="btn btn-ghost bg-white">All orders</Link>
          <Link to="/seller/products" className="btn btn-ghost bg-white">All products</Link>
          <Link to="/seller/offers" className="btn btn-ghost bg-white">All Dor-Dam offers</Link>
        </div>

        <section className="tile overflow-hidden md:col-span-6 lg:col-span-12">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <h2 className="text-xl font-bold">People</h2>
            <form className="relative w-full max-w-xs" onSubmit={(e) => { e.preventDefault(); loadUsers(q); }}>
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input className="input h-10 pl-9" placeholder="Search name, email, shop" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
            </form>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="border-y border-line text-left text-ink-3">
                <tr><th className="p-4 font-semibold">Name</th><th className="p-4 font-semibold">Role</th><th className="p-4 font-semibold">Joined</th><th className="p-4 font-semibold">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users?.map((u) => (
                  <tr key={u.id}>
                    <td className="p-4"><p className="font-semibold">{u.name}{u.shop_name && u.role !== 'customer' ? `, ${u.shop_name}` : ''}</p><p className="text-xs text-ink-3">{u.email}</p></td>
                    <td className="p-4">
                      <select className="input h-9 w-32" value={u.role} disabled={u.id === me.id} onChange={(e) => patch(u, { role: e.target.value })} aria-label={`Role for ${u.name}`}>
                        <option value="customer">Customer</option><option value="seller">Seller</option><option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="p-4 text-ink-2">{shortDate(u.created_at)}</td>
                    <td className="p-4">
                      <button disabled={u.id === me.id} onClick={() => patch(u, { is_active: !u.is_active })}
                        className={`chip ${u.is_active ? 'bg-paddy-soft text-paddy' : 'bg-sindoor-soft text-sindoor'}`}>
                        {u.is_active ? 'Active' : 'Suspended'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
