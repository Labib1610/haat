// Public shop (seller) page
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageCircle, UserPlus, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import Share from '../components/Share';
import { api } from '../lib/api';
import { toDate } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import ProductCard from '../components/ProductCard';
import { Spinner, Empty, Rating } from '../components/ui';

export default function Shop() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [shop, setShop] = useState(null);
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api.get(`/shops/${id}`).then((d) => setShop(d.shop)).catch(() => setError(true));
    api.get(`/products?seller=${id}&limit=48&sort=popular`).then((d) => setItems(d.items));
  }, [id]);

  if (error) return <Empty title="Shop not found" />;
  if (!shop || !items) return <Spinner />;

  const message = async () => {
    if (!user) return navigate(`/login?next=/shops/${id}`);
    const { conversation } = await api.post('/conversations', { sellerId: shop.id });
    navigate(`/messages?c=${conversation.id}`);
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-[var(--radius-tile)] bg-ink p-7 text-white md:col-span-2">
          <p className="text-sm text-white/60">{shop.city}, on Haat since {toDate(shop.created_at).getFullYear()}</p>
          <h1 className="mt-1 text-4xl font-bold">{shop.shop_name}</h1>
          <p className="mt-3 max-w-2xl text-white/80">{shop.shop_bio}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {user?.id !== shop.id && (
              <>
                <button className="btn btn-mustard" onClick={async () => {
                  if (!user) return navigate(`/login?next=/shops/${id}`);
                  try { const r = await api.post(`/shops/${shop.id}/follow`); setShop((s) => ({ ...s, following: r.following, followers: r.followers })); }
                  catch (e) { toast.error(e.message); }
                }} aria-pressed={shop.following}>
                  {shop.following ? <><Check size={17} aria-hidden="true" /> Following</> : <><UserPlus size={17} aria-hidden="true" /> Follow</>}
                </button>
                <button className="btn border border-white/30 text-white hover:bg-white/10" onClick={message}><MessageCircle size={17} aria-hidden="true" /> Message</button>
              </>
            )}
            <Share title={shop.shop_name} text={`${shop.shop_name} on Haat`} className="btn border border-white/30 text-white hover:bg-white/10" />
          </div>
        </div>
        <div className="tile grid grid-cols-2 gap-4 p-6">
          <div><p className="num text-3xl font-bold">{shop.products}</p><p className="text-sm text-ink-2">Items</p></div>
          <div><p className="num text-3xl font-bold">{shop.sold}</p><p className="text-sm text-ink-2">Sold</p></div>
          <div><p className="num text-3xl font-bold">{shop.followers}</p><p className="text-sm text-ink-2">Followers</p></div>
          <div>{shop.rating ? <Rating value={shop.rating} size={18} /> : <span className="text-sm text-ink-3">No ratings yet</span>}
            <p className="text-sm text-ink-2">Average rating</p></div>
        </div>
      </section>
      {items.length === 0 ? <Empty title="No items listed yet" /> : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{items.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      )}
    </div>
  );
}
