import { useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui';

export default function Account() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({
    name: user.name || '', phone: user.phone || '', address: user.address || '', city: user.city || '', postal_code: user.postal_code || '',
    shop_name: user.shop_name || '', shop_bio: user.shop_bio || '',
  });
  const [pw, setPw] = useState({ current_password: '', new_password: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const seller = user.role !== 'customer';

  const save = async (e) => {
    e.preventDefault();
    try { await updateProfile(form); toast.success('Profile saved'); } catch (err) { toast.error(err.message); }
  };
  const changePw = async (e) => {
    e.preventDefault();
    try { await api.patch('/auth/me/password', pw); setPw({ current_password: '', new_password: '' }); toast.success('Password changed'); }
    catch (err) { toast.error(err.message); }
  };

  return (
    <div>
      <PageHeader title="Account">Your delivery details fill in automatically at checkout.</PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <form className="tile flex flex-col gap-4 p-6 sm:p-7 lg:col-span-2" onSubmit={save}>
          <h2 className="text-xl font-bold">Profile and delivery</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field"><span>Full name</span><input className="input" value={form.name} onChange={set('name')} required /></label>
            <label className="field"><span>Phone</span><input className="input" value={form.phone} onChange={set('phone')} /></label>
            <label className="field sm:col-span-2"><span>Address</span><input className="input" value={form.address} onChange={set('address')} /></label>
            <label className="field"><span>City</span><input className="input" value={form.city} onChange={set('city')} /></label>
            <label className="field"><span>Postal code</span><input className="input" value={form.postal_code} onChange={set('postal_code')} /></label>
            {seller && (
              <>
                <label className="field sm:col-span-2"><span>Shop name</span><input className="input" value={form.shop_name} onChange={set('shop_name')} /></label>
                <label className="field sm:col-span-2"><span>Shop story</span><textarea className="input" rows={3} value={form.shop_bio} onChange={set('shop_bio')} /></label>
              </>
            )}
          </div>
          <button className="btn btn-primary self-start">Save profile</button>
        </form>
        <div className="flex flex-col gap-4">
          <section className="tile p-6">
            <p className="text-sm text-ink-3">Signed in as</p>
            <p className="font-semibold">{user.email}</p>
            <span className="chip mt-2 bg-mist capitalize">{user.role}</span>
          </section>
          <form className="tile flex flex-col gap-3 p-6" onSubmit={changePw}>
            <h2 className="text-xl font-bold">Change password</h2>
            <label className="field"><span>Current password</span><input className="input" type="password" required value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} autoComplete="current-password" /></label>
            <label className="field"><span>New password</span><input className="input" type="password" minLength={8} required value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} autoComplete="new-password" /></label>
            <button className="btn btn-ghost self-start">Change password</button>
          </form>
        </div>
      </div>
    </div>
  );
}
