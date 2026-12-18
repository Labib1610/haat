// Haat Together on the product page: start a group or join one, then share the link.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Users } from 'lucide-react';
import { api } from '../lib/api';
import { taka, timeLeft } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useSocketEvent } from '../context/RealtimeContext';
import Share from './Share';

export function GroupProgress({ group }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`${group.joined} of ${group.target_size} joined`}>
      {Array.from({ length: group.target_size }, (_, i) => (
        <span key={i} className={i < group.joined ? 'grid size-8 place-items-center rounded-full bg-ink text-xs font-bold text-white'
          : 'size-8 rounded-full border-2 border-dashed border-ink/30'}>
          {i < group.joined ? group.members[i]?.name?.[0] : ''}
        </span>
      ))}
    </div>
  );
}

export default function TogetherPanel({ product, initialGroups = [] }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [groups, setGroups] = useState(initialGroups);
  const [busy, setBusy] = useState(false);
  const saving = product.price - product.group_price;

  useSocketEvent('group:update', ({ group }) => {
    if (group.product.id !== product.id) return;
    setGroups((gs) => (group.status === 'open'
      ? [...gs.filter((g) => g.id !== group.id), group].sort((a, b) => a.id - b.id)
      : gs.filter((g) => g.id !== group.id)));
  });

  const act = async (fn) => {
    if (!user) return navigate(`/login?next=/product/${product.slug}`);
    setBusy(true);
    try { const { group } = await fn(); navigate(`/together/${group.id}`); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const mine = groups.find((g) => g.is_member);
  const own = user?.id === product.seller_id;

  return (
    <section className="tile p-5">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Users size={20} aria-hidden="true" /> Haat Together</h2>
      <p className="mt-1 text-sm text-ink-2">
        Buy with {product.group_size - 1} {product.group_size === 2 ? 'other person' : 'others'} and everyone pays <span className="num font-semibold text-ink">{taka(product.group_price)}</span> instead
        of {taka(product.price)}, saving {taka(saving)} each. Groups stay open for 48 hours.
      </p>

      {groups.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {groups.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-mist p-3">
              <div className="flex items-center gap-3">
                <GroupProgress group={g} />
                <span className="text-sm text-ink-2">{g.spots_left} {g.spots_left === 1 ? 'spot' : 'spots'} left, {timeLeft(g.expires_at)}</span>
              </div>
              {g.is_member ? <Link to={`/together/${g.id}`} className="btn btn-ghost btn-sm bg-white">Your group</Link>
                : !own && !mine && <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => act(() => api.post(`/groups/${g.id}/join`))}>Join</button>}
            </li>
          ))}
        </ul>
      )}

      {!own && (
        <div className="mt-4 flex flex-wrap gap-2">
          {mine ? (
            <Share title={`Join my group for ${product.title}`} text={`Join my Haat Together group: ${product.title} for ${taka(product.group_price)} instead of ${taka(product.price)}.`}
              path={`/together/${mine.id}`} label="Invite friends" className="btn btn-mustard btn-sm" />
          ) : (
            <button className="btn btn-ghost" disabled={busy || product.stock < product.group_size} onClick={() => act(() => api.post('/groups', { productId: product.id }))}>
              Start a group and invite friends
            </button>
          )}
        </div>
      )}
    </section>
  );
}
