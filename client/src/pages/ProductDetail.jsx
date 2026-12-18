import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MapPin, MessageCircle, ShoppingBag, Minus, Plus, Star, Heart, UserPlus, Check } from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import TogetherPanel from '../components/TogetherPanel';
import Share from '../components/Share';
import { rememberProduct } from '../lib/recent';
import MediaPicker, { MediaChip, MediaView } from '../components/MediaPicker';
import { api } from '../lib/api';
import { shortDate, toDate } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import DorDamPanel from '../components/DorDamPanel';
import ProductCard from '../components/ProductCard';
import { Spinner, Rating, Price, ProductImage, Empty } from '../components/ui';

export default function ProductDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { add } = useCart();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [qty, setQty] = useState(1);
  const wishlist = useWishlist();

  const load = useCallback(() => {
    api.get(`/products/${slug}`).then((d) => { setData(d); rememberProduct(d.product.id); }).catch((e) => setError(e));
  }, [slug]);
  useEffect(() => { setData(null); setQty(1); load(); }, [load]);

  if (error) return <Empty title="We couldn't find that item" action={<Link className="btn btn-primary" to="/shop">Back to the shop</Link>}>It may have been sold out or removed by the maker.</Empty>;
  if (!data) return <Spinner />;
  const { product: p, reviews, related, seller, myOffer, canReview } = data;
  const own = user?.id === p.seller_id;
  const toggleFollow = async () => {
    if (!user) return navigate(`/login?next=/product/${p.slug}`);
    try {
      const r = await api.post(`/shops/${seller.id}/follow`);
      setData((d) => ({ ...d, following: r.following, seller: { ...d.seller, followers: r.followers } }));
    } catch (e) { toast.error(e.message); }
  };

  const messageSeller = async () => {
    if (!user) return navigate(`/login?next=/product/${p.slug}`);
    const { conversation } = await api.post('/conversations', { sellerId: p.seller_id, productId: p.id });
    navigate(`/messages?c=${conversation.id}&p=${p.id}`);
  };

  return (
    <div className="flex flex-col gap-4">
      <nav className="text-sm text-ink-3" aria-label="Breadcrumb">
        <Link to="/shop" className="hover:text-ink">Shop</Link> <span aria-hidden="true">/</span>{' '}
        <Link to={`/shop?category=${p.category_slug}`} className="hover:text-ink">{p.category_name}</Link>
      </nav>

      <div className="grid gap-4 lg:grid-cols-12">
        <figure className="tile lift relative overflow-hidden bg-mist lg:col-span-7 lg:row-span-3">
          <div className="aspect-square bg-mist lg:aspect-auto lg:h-full lg:min-h-[520px]"><ProductImage src={p.image_url} alt={p.title} /></div>
          {p.image_credit && (
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent px-4 pb-3 pt-8 text-xs text-white/90">{p.image_credit}</figcaption>
          )}
        </figure>

        <section className="tile flex flex-col gap-4 p-6 sm:p-7 lg:col-span-5">
          <div>
            <Link to={`/shops/${seller.id}`} className="text-sm font-semibold text-ink-2 hover:text-ink">{seller.shop_name}</Link>
            <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{p.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-2">
              {p.rating_count > 0 && <Rating value={p.rating_avg} count={p.rating_count} />}
              {p.origin && <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden="true" /> {p.origin}</span>}
              <span className="num">{p.sold_count} sold</span>
            </div>
          </div>
          <Price amount={p.price} className="text-4xl" />
          <p className={p.stock > 3 ? 'text-sm text-paddy' : 'text-sm font-semibold text-sindoor'}>
            {p.stock === 0 ? 'Sold out' : p.stock <= 3 ? `Only ${p.stock} left` : `In stock (${p.stock})`}
          </p>
          {!own && p.stock > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-11 items-center rounded-full bg-mist">
                <button className="grid size-11 place-items-center" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity"><Minus size={16} /></button>
                <span className="num w-8 text-center font-semibold" aria-live="polite">{qty}</span>
                <button className="grid size-11 place-items-center" onClick={() => setQty((q) => Math.min(p.stock, q + 1))} aria-label="Increase quantity"><Plus size={16} /></button>
              </div>
              <button className="btn btn-primary flex-1" onClick={() => (user ? add(p.id, qty) : navigate(`/login?next=/product/${p.slug}`))}>
                <ShoppingBag size={17} aria-hidden="true" /> Add to cart
              </button>
            </div>
          )}
          {!own && (
            <button className="btn btn-ghost" onClick={messageSeller}>
              <MessageCircle size={17} aria-hidden="true" /> Ask {seller.shop_name}
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-ghost btn-sm" onClick={() => wishlist.toggle(p.id)} aria-pressed={wishlist.has(p.id)}>
              <Heart size={15} className={wishlist.has(p.id) ? 'fill-sindoor text-sindoor' : ''} aria-hidden="true" /> {wishlist.has(p.id) ? 'Saved' : 'Save'}
            </button>
            <Share title={p.title} text={`${p.title} from ${seller.shop_name} on Haat`} />
          </div>
          {own && <Link className="btn btn-ghost" to={`/seller/products/${p.id}`}>Edit this product</Link>}
        </section>

        {(p.dordam_enabled || p.group_enabled) && (
          <div className="flex flex-col gap-4 lg:col-span-5">
            {p.dordam_enabled && <DorDamPanel product={p} initialOffer={myOffer} />}
            {p.group_enabled && <TogetherPanel product={p} initialGroups={data.groups} />}
          </div>
        )}

        <section className="tile p-6 sm:p-7 lg:col-span-7">
          <h2 className="text-2xl font-bold">About this piece</h2>
          <p className="mt-3 max-w-prose whitespace-pre-line leading-relaxed text-ink-2">{p.description}</p>
        </section>

        <section className="flex flex-col justify-between gap-4 rounded-[var(--radius-tile)] bg-ink p-6 text-white lg:col-span-5">
          <div>
            <p className="text-sm text-white/60">Made by</p>
            <h2 className="text-2xl font-bold">{seller.shop_name}</h2>
            <p className="mt-2 text-sm text-white/80">{seller.shop_bio}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-white/70">{seller.city}, selling since {toDate(seller.created_at).getFullYear()}. {seller.followers} {seller.followers === 1 ? 'follower' : 'followers'}</span>
            <div className="flex gap-2">
              {!own && (
                <button className="btn btn-sm border border-white/30 text-white hover:bg-white/10" onClick={toggleFollow} aria-pressed={data.following}>
                  {data.following ? <><Check size={15} aria-hidden="true" /> Following</> : <><UserPlus size={15} aria-hidden="true" /> Follow</>}
                </button>
              )}
              <Link to={`/shops/${seller.id}`} className="btn btn-mustard btn-sm">See all {seller.product_count}</Link>
            </div>
          </div>
        </section>

        <Reviews productId={p.id} reviews={reviews} canReview={canReview} onDone={load} />
      </div>

      {related.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 px-1 text-2xl font-bold">More {p.category_name.toLowerCase()}</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{related.map((r) => <ProductCard key={r.id} product={r} />)}</div>
        </section>
      )}
    </div>
  );
}

function Reviews({ productId, reviews, canReview, onDone }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [media, setMedia] = useState([]); // up to 3 photos + 1 voice note
  const [busy, setBusy] = useState(false);
  const photos = media.filter((m) => m.kind === 'image').length;
  const voices = media.filter((m) => m.kind === 'audio').length;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await api.post(`/products/${productId}/reviews`, { rating, comment, media }); toast.success('Review posted'); onDone(); }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <section className="tile p-6 sm:p-7 lg:col-span-12">
      <h2 className="text-2xl font-bold">Reviews</h2>
      {canReview && (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3 rounded-2xl bg-mist p-4">
          <p className="font-semibold">You bought this. How was it?</p>
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} onClick={() => setRating(n)} role="radio" aria-checked={rating === n} aria-label={`${n} stars`}>
                <Star size={26} className={n <= rating ? 'fill-mustard text-mustard' : 'text-ink-3'} />
              </button>
            ))}
          </div>
          <textarea className="input bg-white" rows={3} placeholder="What should other buyers know?" value={comment} onChange={(e) => setComment(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-full bg-white pr-3">
              <MediaPicker onAdd={(m) => setMedia((list) => [...list, m])} allowImages={photos < 3} allowAudio={voices < 1} disabled={photos >= 3 && voices >= 1} compact />
              <span className="text-xs text-ink-3">Add up to 3 real photos and a voice note</span>
            </div>
            {media.map((m) => <MediaChip key={m.url} media={m} onRemove={() => setMedia((list) => list.filter((x) => x.url !== m.url))} />)}
          </div>
          <button className="btn btn-primary self-start" disabled={busy}>Post review</button>
        </form>
      )}
      {reviews.length === 0 ? <p className="mt-3 text-ink-2">No reviews yet.</p> : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line p-4">
              <div className="flex items-center justify-between"><span className="font-semibold">{r.user_name}</span><Rating value={r.rating} /></div>
              {r.comment && <p className="mt-2 text-sm text-ink-2">{r.comment}</p>}
              {r.media?.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {r.media.filter((m) => m.kind === 'image').map((m) => (
                    <a key={m.url} href={m.url} target="_blank" rel="noreferrer" className="size-20 overflow-hidden rounded-xl bg-mist">
                      <img src={m.url} alt={`Photo from ${r.user_name}`} loading="lazy" className="size-full object-cover" />
                    </a>
                  ))}
                  {r.media.filter((m) => m.kind === 'audio').map((m) => <MediaView key={m.url} url={m.url} kind="audio" />)}
                </div>
              )}
              <p className="mt-2 text-xs text-ink-3">{shortDate(r.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
