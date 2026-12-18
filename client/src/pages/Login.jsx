import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const DEMO = [
  ['Buyer', 'customer@haat.test'],
  ['Seller', 'seller@haat.test'],
  ['Admin', 'admin@haat.test'],
];

export default function Login() {
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const next = params.get('next') || '/';
  if (user) return <Navigate to={next} replace />;

  const submit = async (e, creds = form) => {
    e?.preventDefault();
    setBusy(true);
    try {
      const u = await login(creds.email, creds.password);
      toast.success(`Welcome back, ${u.name.split(' ')[0]}`);
      navigate(next === '/' && u.role !== 'customer' ? '/seller' : next, { replace: true });
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-5">
      <form className="tile flex flex-col gap-4 p-7 sm:p-9 md:col-span-3" onSubmit={submit}>
        <h1 className="text-3xl font-bold">Log in</h1>
        <label className="field"><span>Email</span>
          <input className="input" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label className="field"><span>Password</span>
          <input className="input" type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </label>
        <button className="btn btn-primary mt-2 h-12" disabled={busy}>Log in</button>
        <p className="text-sm text-ink-2">New to Haat? <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-ink underline">Create an account</Link></p>
      </form>
      <aside className="stitch flex flex-col gap-3 rounded-[var(--radius-tile)] bg-mustard-soft p-7 md:col-span-2">
        <h2 className="text-xl font-bold">Trying the demo?</h2>
        <p className="text-sm text-ink-2">Every demo account uses the password <span className="num font-semibold">Password123!</span></p>
        {DEMO.map(([role, email]) => (
          <button key={email} type="button" disabled={busy} className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 text-left hover:ring-2 hover:ring-ink"
            onClick={() => submit(null, { email, password: 'Password123!' })}>
            <span><span className="block font-semibold">{role}</span><span className="text-xs text-ink-3">{email}</span></span>
            <span className="text-sm font-semibold">Log in</span>
          </button>
        ))}
      </aside>
    </div>
  );
}
