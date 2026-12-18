// Create / edit a product, including image upload and the seller's private Dor-Dam rules.
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Upload, Handshake, Users } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../../lib/api';
import { taka } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import SellerNav from '../../components/SellerNav';
import { Spinner, PageHeader, ProductImage } from '../../components/ui';

const EMPTY = { title: '', description: '', category_id: '', price: '', stock: 1, image_url: '', origin: '', is_active: true, is_featured: false,
  dordam_enabled: false, dordam_mode: 'auto', floor_price: '', auto_accept_price: '',
  group_enabled: false, group_size: 3, group_price: '', image_credit: '' };

export default function ProductForm() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(id ? null : EMPTY);
  const [categories, setCategories] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/categories').then((d) => {
      setCategories(d.categories);
      if (!id) setForm((f) => ({ ...f, category_id: f.category_id || d.categories[0]?.id }));
    });
    if (id) {
      api.get('/seller/products').then((d) => {
        const p = d.products.find((x) => x.id === Number(id));
        if (!p) { toast.error('Product not found'); navigate('/seller/products'); return; }
        setForm({ ...EMPTY, ...p, floor_price: p.floor_price ?? '', auto_accept_price: p.auto_accept_price ?? '', image_url: p.image_url ?? '',
          origin: p.origin ?? '', group_enabled: !!p.group_enabled, group_size: p.group_size ?? 3, group_price: p.group_price ?? '',
          image_credit: p.image_credit ?? '', dordam_mode: p.dordam_mode || 'auto' });
      });
    }
  }, [id, navigate]);

  if (!form) return <Spinner />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const price = Number(form.price) || 0;

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    try { const { url } = await api.post('/uploads', fd); setForm((f) => ({ ...f, image_url: url })); toast.success('Image uploaded'); }
    catch (err) { toast.error(err.message); }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const payload = {
      ...form,
      category_id: Number(form.category_id), price: Number(form.price), stock: Number(form.stock),
      floor_price: form.dordam_enabled && form.dordam_mode === 'auto' && form.floor_price !== '' ? Number(form.floor_price) : null,
      auto_accept_price: form.dordam_enabled && form.dordam_mode === 'auto' && form.auto_accept_price !== '' ? Number(form.auto_accept_price) : null,
      group_size: form.group_enabled ? Number(form.group_size) : null,
      group_price: form.group_enabled && form.group_price !== '' ? Number(form.group_price) : null,
    };
    for (const k of ['id', 'slug', 'seller_id', 'rating_avg', 'rating_count', 'sold_count', 'created_at', 'updated_at', 'category_name', 'shop_name']) delete payload[k];
    try {
      if (id) await api.patch(`/seller/products/${id}`, payload);
      else await api.post('/seller/products', payload);
      toast.success(id ? 'Product saved' : 'Product listed');
      navigate('/seller/products');
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title={id ? 'Edit product' : 'Add a product'} />
      <SellerNav />
      <form className="grid gap-4 lg:grid-cols-12" onSubmit={submit}>
        <section className="tile flex flex-col gap-4 self-start p-6 sm:p-7 lg:col-span-8">
          <label className="field"><span>Title</span><input className="input" required minLength={3} value={form.title} onChange={set('title')} placeholder="e.g. Lotus Pond Nakshi Kantha Throw" /></label>
          <label className="field"><span>Description</span><textarea className="input" rows={5} value={form.description} onChange={set('description')} placeholder="Materials, size, how it's made, care instructions" /></label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="field"><span>Craft</span>
              <select className="input" value={form.category_id} onChange={set('category_id')} required>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="field"><span>Price (৳)</span><input className="input num" type="number" min={1} required value={form.price} onChange={set('price')} /></label>
            <label className="field"><span>Stock</span><input className="input num" type="number" min={0} required value={form.stock} onChange={set('stock')} /></label>
          </div>
          <label className="field"><span>Made in <span className="font-normal text-ink-3">(district or village)</span></span><input className="input" value={form.origin} onChange={set('origin')} placeholder="Jamalpur" /></label>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-ink" checked={form.is_active} onChange={set('is_active')} /> Listed in the shop</label>
            {user.role === 'admin' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-ink" checked={form.is_featured} onChange={set('is_featured')} /> Feature on the homepage</label>}
          </div>
        </section>

        <div className="flex flex-col gap-4 lg:col-span-4">
          <section className="tile flex flex-col gap-3 p-6">
            <h2 className="text-lg font-bold">Photo</h2>
            <div className="aspect-square overflow-hidden rounded-2xl bg-mist">{form.image_url ? <ProductImage src={form.image_url} alt="Product preview" /> : <div className="grid size-full place-items-center text-sm text-ink-3">No photo yet</div>}</div>
            <label className="btn btn-ghost cursor-pointer"><Upload size={16} aria-hidden="true" /> Upload image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={upload} /></label>
            <input className="input text-xs" value={form.image_url} onChange={set('image_url')} placeholder="…or paste an image URL" aria-label="Image URL" />
            <input className="input text-xs" value={form.image_credit} onChange={set('image_credit')} placeholder="Photo credit (optional), e.g. Photo: Jane Doe on Unsplash" aria-label="Photo credit" />
          </section>

          <section className="stitch flex flex-col gap-3 rounded-[var(--radius-tile)] bg-mustard-soft p-6">
            <label className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-lg font-bold"><Handshake size={18} aria-hidden="true" /> Accept Dor-Dam offers</span>
              <input type="checkbox" className="size-5 accent-ink" checked={form.dordam_enabled} onChange={set('dordam_enabled')} />
            </label>
            <p className="text-sm text-ink-2">Buyers can propose a lower price. Choose whether the assistant answers routine offers for you, or you answer every one yourself.</p>
            {form.dordam_enabled && (
              <>
                <div className="grid grid-cols-2 gap-1 rounded-full bg-white p-1" role="radiogroup" aria-label="Who answers offers">
                  {[['auto', 'Assistant helps'], ['manual', 'I answer all']].map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={form.dordam_mode === v} onClick={() => setForm({ ...form, dordam_mode: v })}
                      className={clsx('h-9 rounded-full text-sm font-semibold', form.dordam_mode === v ? 'bg-ink text-white' : 'text-ink-2')}>{l}</button>
                  ))}
                </div>
                {form.dordam_mode === 'manual' ? (
                  <p className="rounded-xl bg-white p-3 text-xs text-ink-2">
                    Every offer comes to you. Accept, counter or decline from your offer inbox or the chat. You can also send a buyer a special price from Messages.
                  </p>
                ) : (
                  <>
                    <label className="field"><span>Auto-accept at or above (৳)</span>
                      <input className="input num bg-white" type="number" min={1} value={form.auto_accept_price} onChange={set('auto_accept_price')} placeholder={price ? String(Math.round(price * 0.9)) : ''} />
                    </label>
                    <label className="field"><span>Floor: auto-counter below (৳)</span>
                      <input className="input num bg-white" type="number" min={1} value={form.floor_price} onChange={set('floor_price')} placeholder={price ? String(Math.round(price * 0.8)) : ''} />
                    </label>
                    {price > 0 && (
                      <p className="rounded-xl bg-white p-3 text-xs text-ink-2">
                        Offers from {taka(form.auto_accept_price || price)} are accepted. Offers between {taka(form.floor_price || 0)} and that come to you to decide.
                        Lower offers get a counter-offer that moves closer to your auto-accept price each round.
                      </p>
                    )}
                  </>
                )}
              </>
            )}
          </section>

          <section className="tile flex flex-col gap-3 p-6">
            <label className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-lg font-bold"><Users size={18} aria-hidden="true" /> Haat Together</span>
              <input type="checkbox" className="size-5 accent-ink" checked={form.group_enabled} onChange={set('group_enabled')} />
            </label>
            <p className="text-sm text-ink-2">Offer a lower price when several buyers buy together. Buyers start a group and invite friends.</p>
            {form.group_enabled && (
              <div className="grid grid-cols-2 gap-3">
                <label className="field"><span>Group size</span>
                  <input className="input num" type="number" min={2} max={20} value={form.group_size} onChange={set('group_size')} />
                </label>
                <label className="field"><span>Price each (৳)</span>
                  <input className="input num" type="number" min={1} value={form.group_price} onChange={set('group_price')} placeholder={price ? String(Math.round(price * 0.85)) : ''} />
                </label>
              </div>
            )}
          </section>
          <button className="btn btn-primary h-12" disabled={busy}>{id ? 'Save changes' : 'List product'}</button>
        </div>
      </form>
    </div>
  );
}
