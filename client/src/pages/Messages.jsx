// Real-time messaging between buyers and sellers / Haat Support.
// Dor-Dam offers appear inline as cards that both sides can act on.
import { useEffect, useRef, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { Send, ArrowLeft, Handshake, LifeBuoy, Tag, X } from 'lucide-react';
import { api } from '../lib/api';
import { taka, clock, relative, timeLeft } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { useCart } from '../context/CartContext';
import { Spinner, OfferChip } from '../components/ui';
import MediaPicker, { MediaChip, MediaView } from '../components/MediaPicker';

export default function Messages() {
  const { user } = useAuth();
  const { socket, refreshUnread } = useRealtime();
  const [params, setParams] = useSearchParams();
  const [convs, setConvs] = useState(null);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState(null); // { url, kind } once uploaded
  const endRef = useRef(null);
  const typingTimer = useRef(null);
  const activeId = Number(params.get('c')) || null;

  const loadConvs = useCallback(() => api.get('/conversations').then((d) => { setConvs(d.conversations); return d.conversations; }), []);

  // Open support chat on ?support=1
  useEffect(() => {
    if (params.get('support')) {
      api.post('/conversations', { support: true }).then(({ conversation }) => setParams({ c: conversation.id }, { replace: true }));
    } else loadConvs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeId) { setActive(null); return; }
    api.get(`/conversations/${activeId}/messages`).then((d) => {
      setActive(d.conversation);
      setMessages(d.messages);
      api.post(`/conversations/${activeId}/read`).then(() => { refreshUnread(); loadConvs(); });
    }).catch((e) => toast.error(e.message));
  }, [activeId, loadConvs, refreshUnread]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages, typing]);

  useSocketEvent('message:new', ({ conversationId, message }) => {
    if (conversationId === activeId) {
      setMessages((m) => (m.some((x) => x.id === message.id) ? m : [...m, message]));
      if (message.sender_id !== user.id) api.post(`/conversations/${activeId}/read`).then(refreshUnread);
      setTyping(false);
    }
    loadConvs();
  });
  useSocketEvent('offer:update', ({ offer }) => {
    setMessages((ms) => ms.map((m) => (m.offer_id === offer.id ? { ...m, offer: { ...m.offer, ...offer } } : m)));
  });
  useSocketEvent('conversation:typing', ({ conversationId, typing: t }) => { if (conversationId === activeId) setTyping(t); });
  useSocketEvent('presence', ({ userId, online }) => setConvs((cs) => cs?.map((c) => (c.other_id === userId ? { ...c, online } : c))));

  const send = (e) => {
    e.preventDefault();
    const body = text.trim();
    if ((!body && !attachment) || !socket) return;
    const productId = Number(params.get('p')) || undefined;
    const file = attachment;
    setText('');
    setAttachment(null);
    socket.emit('message:send', { conversationId: activeId, body, productId, attachment: file || undefined }, (ack) => {
      if (!ack?.ok) { toast.error(ack?.error || 'Message not sent'); setText(body); setAttachment(file); }
    });
    if (productId) setParams({ c: activeId }, { replace: true });
    socket.emit('typing', { conversationId: activeId, typing: false });
  };

  const onType = (e) => {
    setText(e.target.value);
    if (!socket) return;
    socket.emit('typing', { conversationId: activeId, typing: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket.emit('typing', { conversationId: activeId, typing: false }), 1500);
  };

  if (!convs) return <Spinner />;
  const current = convs.find((c) => c.id === activeId);
  // Only the newest message for each offer shows action buttons
  const latestForOffer = {};
  for (const m of messages) if (m.offer_id) latestForOffer[m.offer_id] = m.id;

  return (
    <div className="tile grid h-[calc(100dvh-10rem)] min-h-[520px] overflow-hidden md:grid-cols-[320px_1fr]">
      <aside className={clsx('flex flex-col border-line md:border-r', activeId && 'hidden md:flex')}>
        <div className="flex items-center justify-between border-b border-line p-4">
          <h1 className="text-2xl font-bold">Messages</h1>
          {user.role !== 'admin' && (
            <button className="btn btn-ghost btn-sm" onClick={() => api.post('/conversations', { support: true }).then(({ conversation }) => { loadConvs(); setParams({ c: conversation.id }); })}>
              <LifeBuoy size={15} aria-hidden="true" /> Support
            </button>
          )}
        </div>
        <ul className="flex-1 overflow-y-auto p-2">
          {convs.length === 0 && <li className="p-4 text-sm text-ink-2">No conversations yet. Use “Ask the workshop” on any product to start one.</li>}
          {convs.map((c) => (
            <li key={c.id}>
              <button onClick={() => setParams({ c: c.id })}
                className={clsx('flex w-full items-center gap-3 rounded-2xl p-3 text-left', c.id === activeId ? 'bg-mist' : 'hover:bg-mist/60')}>
                <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-ink font-display text-lg font-bold text-white">
                  {c.kind === 'support' && c.buyer_id === user.id ? <LifeBuoy size={18} /> : c.other_name[0]}
                  {c.online && <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-white bg-paddy" aria-label="online" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{c.other_name}{c.kind === 'support' && c.buyer_id !== user.id ? ' (support)' : ''}</span>
                    <span className="shrink-0 text-xs text-ink-3">{relative(c.last_message_at)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm text-ink-2">{c.last_body || 'No messages yet'}</span>
                    {c.unread > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-sindoor px-1 text-[11px] font-bold text-white">{c.unread}</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className={clsx('flex min-h-0 flex-col', !activeId && 'hidden md:flex')}>
        {!active ? (
          <div className="grid flex-1 place-items-center p-8 text-center text-ink-2">Choose a conversation to read it here.</div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-line p-4">
              <button className="grid size-10 place-items-center rounded-full hover:bg-mist md:hidden" onClick={() => setParams({})} aria-label="Back to conversations"><ArrowLeft size={18} /></button>
              <div>
                <p className="font-semibold">{current?.other_name}</p>
                <p className="text-xs text-ink-3">{typing ? 'typing…' : current?.online ? 'Online now' : 'Offline. They will see your message later.'}</p>
              </div>
            </header>
            <ol className="flex flex-1 flex-col gap-3 overflow-y-auto bg-mist/50 p-4" aria-live="polite">
              {messages.map((m) => (
                <Message key={m.id} m={m} me={user} conv={active} showActions={latestForOffer[m.offer_id] === m.id} />
              ))}
              {typing && <li className="w-fit rounded-2xl bg-white px-4 py-2 text-sm text-ink-3">typing…</li>}
              <li ref={endRef} aria-hidden="true" />
            </ol>
            {active.kind === 'seller' && active.seller_id === user.id && <SellerOfferBox conversationId={active.id} />}
            {attachment && (
              <div className="border-t border-line bg-mist/50 px-3 pt-3">
                <MediaChip media={attachment} onRemove={() => setAttachment(null)} />
              </div>
            )}
            <form onSubmit={send} className="flex items-center gap-1.5 border-t border-line p-3">
              {params.get('p') && <span className="chip shrink-0 bg-mustard-soft">About a product</span>}
              <MediaPicker onAdd={setAttachment} disabled={!!attachment} compact />
              <label className="sr-only" htmlFor="msg">Message</label>
              <input id="msg" className="input rounded-full" placeholder={attachment ? 'Add a caption (optional)' : 'Write a message'}
                value={text} onChange={onType} autoComplete="off" />
              <button className="btn btn-primary size-11 shrink-0 p-0" disabled={!text.trim() && !attachment} aria-label="Send"><Send size={18} /></button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

function Message({ m, me, conv, showActions }) {
  const mine = m.sender_id === me.id;
  const bot = m.sender_id == null;
  if (m.type === 'system') return <li className="mx-auto max-w-md rounded-full bg-white px-4 py-1.5 text-center text-xs text-ink-2">{m.body}</li>;

  const bubble = clsx('max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5',
    mine ? 'ml-auto rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-white');
  return (
    <li className={clsx('flex flex-col', mine ? 'items-end' : 'items-start')}>
      {m.product_title && m.type === 'text' && (
        <Link to={`/product/${m.product_slug}`} className="mb-1 flex items-center gap-2 rounded-xl bg-white p-1.5 pr-3 text-xs">
          <img src={m.product_image} alt="" className="size-8 rounded-lg object-cover" />{m.product_title}
        </Link>
      )}
      {m.type === 'offer' ? (
        <div className={clsx('stitch max-w-[85%] rounded-2xl bg-mustard-soft p-4 sm:max-w-[70%]', mine && 'ml-auto')}>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
            <Handshake size={13} aria-hidden="true" /> {bot ? 'Dor-Dam assistant' : mine ? 'You' : m.sender_name}
            {m.product_title && <> on <Link className="underline" to={`/product/${m.product_slug}`}>{m.product_title}</Link></>}
          </p>
          <p className="mt-1">{m.body}</p>
          {showActions && m.offer && <OfferActions offer={m.offer} me={me} conv={conv} />}
        </div>
      ) : (
        <div className={clsx('flex flex-col gap-1.5', mine ? 'items-end' : 'items-start')}>
          {m.attachment_url && <MediaView url={m.attachment_url} kind={m.attachment_type} />}
          {m.body && <div className={bubble}>{m.body}</div>}
        </div>
      )}
      <span className="mt-1 px-1 text-[11px] text-ink-3">{clock(m.created_at)}{mine && m.read_at ? ', seen' : ''}</span>
    </li>
  );
}

function OfferActions({ offer, me, conv }) {
  const { addDeal } = useCart();
  const [counter, setCounter] = useState(Math.round((offer.amount + offer.list_price) / 20) * 10);
  const [busy, setBusy] = useState(false);
  const isSeller = conv.seller_id === me.id;
  const run = async (url, body) => {
    setBusy(true);
    try { await api.post(url, body); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-mustard/40 pt-3">
      <div className="flex items-center justify-between">
        <OfferChip status={offer.status} />
        {offer.status === 'accepted' && <span className="text-xs text-ink-2">{timeLeft(offer.expires_at)}</span>}
      </div>
      {isSeller && offer.status === 'pending' && (
        <>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(`/offers/${offer.id}/respond`, { action: 'accept' })}>Accept {taka(offer.amount)}</button>
            <button className="btn btn-ghost btn-sm bg-white" disabled={busy} onClick={() => run(`/offers/${offer.id}/respond`, { action: 'reject' })}>Decline</button>
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(`/offers/${offer.id}/respond`, { action: 'counter', amount: Number(counter) }); }}>
            <input type="number" className="input num h-9 bg-white" value={counter} onChange={(e) => setCounter(e.target.value)} aria-label="Counter-offer amount" />
            <button className="btn btn-mustard btn-sm" disabled={busy}>Counter</button>
          </form>
        </>
      )}
      {!isSeller && offer.status === 'countered' && (
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(`/offers/${offer.id}/reply`, { action: 'accept' })}>Accept {taka(offer.amount)}</button>
          <button className="btn btn-ghost btn-sm bg-white" disabled={busy} onClick={() => run(`/offers/${offer.id}/reply`, { action: 'decline' })}>Decline</button>
        </div>
      )}
      {!isSeller && offer.status === 'accepted' && (
        <button className="btn btn-primary btn-sm self-start" onClick={() => addDeal(offer.id)}>Add to cart at {taka(offer.amount)}</button>
      )}
    </div>
  );
}

/** Seller-only: send the buyer a special price on one of your products, straight from the chat. */
function SellerOfferBox({ conversationId }) {
  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ productId: '', amount: '', quantity: 1 });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || products.length) return;
    api.get('/seller/products').then((d) => {
      const list = d.products.filter((p) => p.is_active && p.stock > 0);
      setProducts(list);
      if (list[0]) setForm((f) => ({ ...f, productId: list[0].id, amount: Math.round((list[0].price * 0.9) / 10) * 10 }));
    });
  }, [open, products.length]);

  const product = products.find((p) => p.id === Number(form.productId));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/offers/propose', { conversationId, productId: Number(form.productId), amount: Number(form.amount), quantity: Number(form.quantity) });
      toast.success('Price sent to the buyer');
      setOpen(false);
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  if (!open) {
    return (
      <div className="border-t border-line px-3 pt-3">
        <button type="button" className="chip stitch bg-mustard-soft hover:bg-mustard" onClick={() => setOpen(true)}>
          <Tag size={13} aria-hidden="true" /> Offer this buyer a price
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="stitch animate-pop mx-3 mt-3 flex flex-col gap-3 rounded-2xl bg-mustard-soft p-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-sm font-semibold"><Tag size={14} aria-hidden="true" /> Send a special price</p>
        <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-white" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_120px_80px_auto]">
        <select className="input h-10 bg-white" value={form.productId} aria-label="Product"
          onChange={(e) => { const p = products.find((x) => x.id === Number(e.target.value)); setForm({ ...form, productId: e.target.value, amount: Math.round((p.price * 0.9) / 10) * 10 }); }}>
          {products.map((p) => <option key={p.id} value={p.id}>{p.title} ({taka(p.price)})</option>)}
        </select>
        <input className="input num h-10 bg-white" type="number" min={1} value={form.amount} aria-label="Price per item"
          onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <input className="input num h-10 bg-white" type="number" min={1} max={product?.stock || 1} value={form.quantity} aria-label="Quantity"
          onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
        <button className="btn btn-primary h-10" disabled={busy || !product}>Send</button>
      </div>
      {product && <p className="text-xs text-ink-2">The buyer can accept {taka(Number(form.amount) || 0)} with one tap. An accepted price is held in their cart for 24 hours.</p>}
    </form>
  );
}
