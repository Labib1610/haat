import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const { user, register } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: params.get('seller') ? 'seller' : 'customer', shop_name: '' });
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register({ ...form, shop_name: form.role === 'seller' ? form.shop_name : undefined });
      toast.success('Account created');
      navigate(form.role === 'seller' ? '/seller/products/new' : params.get('next') || '/', { replace: true });
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <form className="tile mx-auto flex max-w-xl flex-col gap-4 p-7 sm:p-9" onSubmit={submit}>
      <h1 className="text-3xl font-bold">Create your account</h1>
      <div className="grid grid-cols-2 gap-2 rounded-full bg-mist p-1" role="radiogroup" aria-label="Account type">
        {[['customer', 'I want to buy'], ['seller', 'I want to sell']].map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={form.role === v} onClick={() => setForm({ ...form, role: v })}
            className={clsx('h-10 rounded-full text-sm font-semibold', form.role === v ? 'bg-ink text-white' : 'text-ink-2')}>{l}</button>
        ))}
      </div>
      <label className="field"><span>Full name</span><input className="input" required minLength={2} value={form.name} onChange={set('name')} autoComplete="name" /></label>
      {form.role === 'seller' && (
        <label className="field"><span>Shop name</span><input className="input" required value={form.shop_name} onChange={set('shop_name')} placeholder="e.g. Shuchi Kantha Ghar" /></label>
      )}
      <label className="field"><span>Email</span><input className="input" type="email" required value={form.email} onChange={set('email')} autoComplete="email" /></label>
      <label className="field"><span>Password</span>
        <input className="input" type="password" required minLength={8} value={form.password} onChange={set('password')} autoComplete="new-password" />
        <small className="text-xs text-ink-3">At least 8 characters. Stored encrypted with bcrypt.</small>
      </label>
      <button className="btn btn-primary mt-2 h-12" disabled={busy}>{form.role === 'seller' ? 'Create account and open shop' : 'Create account'}</button>
      <p className="text-sm text-ink-2">Already have an account? <Link to="/login" className="font-semibold text-ink underline">Log in</Link></p>
    </form>
  );
}
