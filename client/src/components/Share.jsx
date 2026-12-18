// Share a page: native share sheet on phones, otherwise WhatsApp / Facebook / copy link.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Share2, Link2 } from 'lucide-react';

export default function Share({ title, text, path, label = 'Share', className = 'btn btn-ghost btn-sm' }) {
  const [open, setOpen] = useState(false);
  const url = `${window.location.origin}${path || window.location.pathname}`;
  const message = `${text || title} ${url}`;

  const click = async () => {
    if (navigator.share) {
      try { await navigator.share({ title, text: text || title, url }); return; } catch { /* cancelled: fall through */ }
    }
    setOpen((o) => !o);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast.success('Link copied'); } catch { toast.error('Copy failed. Select the address bar instead.'); }
    setOpen(false);
  };

  return (
    <div className="relative">
      <button type="button" className={className} onClick={click} aria-expanded={open}><Share2 size={15} aria-hidden="true" /> {label}</button>
      {open && (
        <div className="tile-sm lift animate-pop absolute right-0 z-30 mt-2 flex w-52 flex-col p-1.5 text-sm">
          <a className="rounded-xl px-3 py-2 hover:bg-mist" target="_blank" rel="noreferrer"
            href={`https://wa.me/?text=${encodeURIComponent(message)}`} onClick={() => setOpen(false)}>WhatsApp</a>
          <a className="rounded-xl px-3 py-2 hover:bg-mist" target="_blank" rel="noreferrer"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} onClick={() => setOpen(false)}>Facebook</a>
          <button type="button" className="flex items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-mist" onClick={copy}>
            <Link2 size={14} aria-hidden="true" /> Copy link
          </button>
        </div>
      )}
    </div>
  );
}
