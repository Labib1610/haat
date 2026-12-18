// /together/:id: the page a shared group link opens. Works before login (join asks to log in).
import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Users, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { taka, timeLeft } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useSocketEvent } from '../context/RealtimeContext';
import { GroupProgress } from '../components/TogetherPanel';
import Share from '../components/Share';
import { Spinner, Empty, ProductImage } from '../components/ui';

export default function Together() {
  const { id } = useParams();
  const { user } = useAuth();
  const { addDeal } = useCart();
  const navigate = useNavigate();
  const [g, setG] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get(`/groups/${id}`).then((d) => setG(d.group)).catch(() => setError(true)), [id]);
  useEffect(() => { load(); }, [load, user]);
  useSocketEvent('group:update', ({ group }) => { if (group.id === Number(id)) load(); });

  if (error) return <Empty title="This group link doesn't work" action={<Link to="/shop?together=1" className="btn btn-primary">See group deals</Link>}>It may have been removed.</Empty>;
  if (!g) return <Spinner />;
  const p = g.product;
  const own = user?.id === p.seller_id;

  const join = async () => {
    if (!user) return navigate(`/login?next=/together/${id}`);
    setBusy(true);
    try { setG((await api.post(`/groups/${id}/join`)).group); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const leave = async () => {
    setBusy(true);
    try { setG((await api.post(`/groups/${id}/leave`)).group); toast.success('You left the group'); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-4 md:grid-cols-5">
      <Link to={`/product/${p.slug}`} className="tile overflow-hidden md:col-span-2">
        <div className="aspect-square bg-mist"><ProductImage src={p.image_url} alt={p.title} /></div>
        <div className="p-5"><p className="text-sm text-ink-3">{p.shop_name}</p><p className="text-xl font-bold">{p.title}</p></div>
      </Link>

      <section className="tile lift flex flex-col gap-5 p-6 sm:p-8 md:col-span-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-2"><Users size={16} aria-hidden="true" /> Haat Together</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">
            {g.status === 'complete' ? 'This group is full' : g.status === 'open' ? `${g.spots_left} more ${g.spots_left === 1 ? 'person' : 'people'} to unlock ${taka(g.group_price)}`
              : 'This group has closed'}
          </h1>
          <p className="mt-2 text-ink-2">
            Everyone in the group pays <span className="num font-semibold text-ink">{taka(g.group_price)}</span> instead of <span className="num">{taka(p.price)}</span>.
            {g.status === 'open' && ` ${timeLeft(g.expires_at)} to fill it.`}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <GroupProgress group={g} />
          <p className="text-sm text-ink-2">{g.members.map((m) => m.name).join(', ')} {g.members.length === 1 ? 'has' : 'have'} joined.</p>
        </div>

        {g.status === 'complete' && g.is_member && (
          <div className="flex flex-col gap-3 rounded-2xl bg-paddy-soft p-4">
            <p className="flex items-center gap-2 font-semibold text-paddy"><CheckCircle2 size={18} aria-hidden="true" /> You unlocked {taka(g.group_price)}</p>
            <button className="btn btn-primary self-start" onClick={async () => { if (await addDeal(g.my_offer_id)) navigate('/cart'); }}>Add to cart at {taka(g.group_price)}</button>
          </div>
        )}

        {g.status === 'open' && (
          <div className="flex flex-wrap gap-2">
            {g.is_member ? (
              <>
                <Share title={`Join my group for ${p.title}`} text={`Join my Haat Together group: ${p.title} for ${taka(g.group_price)} instead of ${taka(p.price)}.`}
                  label="Invite friends" className="btn btn-mustard" />
                <button className="btn btn-ghost" disabled={busy} onClick={leave}>Leave group</button>
              </>
            ) : !own && (
              <button className="btn btn-primary h-12 px-8" disabled={busy} onClick={join}>{user ? `Join for ${taka(g.group_price)}` : 'Log in to join'}</button>
            )}
          </div>
        )}
        {g.status !== 'open' && !g.is_member && <Link to={`/product/${p.slug}`} className="btn btn-ghost self-start">Start a new group</Link>}
        <p className="text-xs text-ink-3">Joining doesn't charge you. When the group fills, the group price waits in your cart for 24 hours.</p>
      </section>
    </div>
  );
}
