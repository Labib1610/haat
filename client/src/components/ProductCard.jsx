import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Handshake, Heart, Users } from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import { ProductImage, Rating, Price } from './ui';

/** Bento-friendly product card. size="lg" fills a 2×2 tile. */
export default function ProductCard({ product: p, size = 'md', className }) {
  const lg = size === 'lg';
  const wishlist = useWishlist();
  const saved = wishlist.has(p.id);
  return (
    <Link to={`/product/${p.slug}`}
      className={clsx('tile group flex flex-col overflow-hidden transition-colors hover:border-ink/40', lg && 'lift', className)}>
      <div className={clsx('relative overflow-hidden bg-mist', lg ? 'aspect-[4/3] md:aspect-auto md:flex-1' : 'aspect-square')}>
        <ProductImage src={p.image_url} alt={p.title} className="transition-transform duration-500 group-hover:scale-[1.03]" />
        {p.dordam_enabled && (
          <span className="chip absolute left-3 top-3 border-2 border-dashed border-mustard bg-white/95 text-ink">
            <Handshake size={13} aria-hidden="true" /> Dor-Dam open
          </span>
        )}
        {p.group_enabled && !p.dordam_enabled && (
          <span className="chip absolute left-3 top-3 bg-white/95 text-ink"><Users size={13} aria-hidden="true" /> Buy together</span>
        )}
        {p.stock === 0 && <span className="chip absolute bottom-3 left-3 bg-ink text-white">Sold out</span>}
        <button type="button" aria-label={saved ? `Remove ${p.title} from saved` : `Save ${p.title}`} aria-pressed={saved}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); wishlist.toggle(p.id); }}
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/95 text-ink shadow-sm hover:scale-105">
          <Heart size={17} className={saved ? 'fill-sindoor text-sindoor' : ''} aria-hidden="true" />
        </button>
      </div>
      <div className={clsx('flex flex-col gap-1.5', lg ? 'p-6' : 'p-4')}>
        <span className="text-xs text-ink-3">{p.shop_name}{p.origin ? `, ${p.origin}` : ''}</span>
        <h3 className={clsx('font-semibold leading-snug', lg ? 'text-2xl' : 'line-clamp-2 text-[0.95rem] font-sans')}
          style={lg ? undefined : { fontStretch: '100%', letterSpacing: 0 }}>{p.title}</h3>
        <div className="mt-1 flex items-center justify-between gap-2">
          <Price amount={p.price} className={lg ? 'text-2xl' : 'text-lg'} />
          {p.rating_count > 0 && <Rating value={p.rating_avg} count={lg ? p.rating_count : undefined} />}
        </div>
      </div>
    </Link>
  );
}
