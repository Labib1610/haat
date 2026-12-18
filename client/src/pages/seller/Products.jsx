import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, Handshake } from 'lucide-react';
import { api } from '../../lib/api';
import { taka } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import SellerNav from '../../components/SellerNav';
import { Spinner, PageHeader, Empty, ProductImage } from '../../components/ui';

function StockCell({ product, onSaved }) {
  const [v, setV] = useState(product.stock);
  const save = async () => {
    if (Number(v) === product.stock) return;
    try { onSaved((await api.patch(`/seller/products/${product.id}/stock`, { stock: Number(v) })).product); toast.success('Stock updated'); }
    catch (e) { toast.error(e.message); setV(product.stock); }
  };
  return (
    <input type="number" min={0} className={`input num h-9 w-20 ${product.stock <= 3 ? 'text-sindoor' : ''}`} value={v} aria-label={`Stock for ${product.title}`}
      onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  );
}

export default function SellerProducts() {
  const { user } = useAuth();
  const [products, setProducts] = useState(null);
  useEffect(() => { api.get('/seller/products').then((d) => setProducts(d.products)); }, []);
  const replace = (p) => setProducts((ps) => ps.map((x) => (x.id === p.id ? { ...x, ...p } : x)));

  const remove = async (p) => {
    if (!window.confirm(`Remove “${p.title}”? Items with past orders are hidden rather than deleted.`)) return;
    try {
      const r = await api.del(`/seller/products/${p.id}`);
      if (r.archived) { replace({ ...p, is_active: false }); toast.success('Hidden from the shop'); }
      else { setProducts((ps) => ps.filter((x) => x.id !== p.id)); toast.success('Product deleted'); }
    } catch (e) { toast.error(e.message); }
  };

  return (
    <div>
      <PageHeader title="Products" actions={<Link to="/seller/products/new" className="btn btn-primary"><Plus size={17} aria-hidden="true" /> Add product</Link>}>
        Edit stock right in the table. Press Enter or click away to save.
      </PageHeader>
      <SellerNav />
      {!products ? <Spinner /> : products.length === 0 ? (
        <Empty title="No products yet" action={<Link to="/seller/products/new" className="btn btn-primary">Add your first product</Link>}>List something you make and buyers can find, message and haggle with you.</Empty>
      ) : (
        <div className="tile overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line text-left text-ink-3">
              <tr>
                <th className="p-4 font-semibold">Product</th>
                {user.role === 'admin' && <th className="p-4 font-semibold">Shop</th>}
                <th className="p-4 font-semibold">Price</th>
                <th className="p-4 font-semibold">Stock</th>
                <th className="p-4 font-semibold">Dor-Dam</th>
                <th className="p-4 font-semibold">Status</th>
                <th className="p-4"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {products.map((p) => (
                <tr key={p.id} className={!p.is_active ? 'opacity-60' : ''}>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="size-12 shrink-0 overflow-hidden rounded-xl bg-mist"><ProductImage src={p.image_url} alt="" /></div>
                      <div><Link to={`/product/${p.slug}`} className="font-semibold hover:underline">{p.title}</Link><p className="text-xs text-ink-3">{p.category_name}</p></div>
                    </div>
                  </td>
                  {user.role === 'admin' && <td className="p-4">{p.shop_name}</td>}
                  <td className="num p-4">{taka(p.price)}</td>
                  <td className="p-4"><StockCell product={p} onSaved={replace} /></td>
                  <td className="p-4">
                    {p.dordam_enabled
                      ? <span className="num inline-flex items-center gap-1.5 text-xs"><Handshake size={14} aria-hidden="true" />{taka(p.floor_price ?? 0)} floor, auto at {taka(p.auto_accept_price ?? p.price)}</span>
                      : <span className="text-xs text-ink-3">Off</span>}
                  </td>
                  <td className="p-4"><span className={`chip ${p.is_active ? 'bg-paddy-soft text-paddy' : 'bg-mist-2 text-ink-3'}`}>{p.is_active ? 'Listed' : 'Hidden'}</span></td>
                  <td className="p-4">
                    <div className="flex justify-end gap-1">
                      <Link to={`/seller/products/${p.id}`} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label={`Edit ${p.title}`}><Pencil size={16} /></Link>
                      <button className="grid size-9 place-items-center rounded-full text-sindoor hover:bg-sindoor-soft" onClick={() => remove(p)} aria-label={`Remove ${p.title}`}><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
