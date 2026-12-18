// Saved items (wishlist). Sellers' price drops on these items trigger a notification.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useWishlist } from '../context/WishlistContext';
import ProductCard from '../components/ProductCard';
import { Spinner, Empty, PageHeader } from '../components/ui';

export default function Saved() {
  const [items, setItems] = useState(null);
  const { ids } = useWishlist();
  useEffect(() => { api.get('/wishlist').then((d) => setItems(d.items)); }, []);
  if (!items) return <Spinner />;
  const shown = items.filter((p) => ids.has(p.id));
  return (
    <div>
      <PageHeader title="Saved items">We'll notify you when the price of anything here drops.</PageHeader>
      {shown.length === 0 ? (
        <Empty title="Nothing saved yet" action={<Link to="/shop" className="btn btn-primary">Browse the shop</Link>}>Tap the heart on any product to keep it here.</Empty>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{shown.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      )}
    </div>
  );
}
