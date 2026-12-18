// Attach a photo / audio file, or record a voice note. Used in chat and in reviews.
import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { ImagePlus, Mic, Square, X, Loader2 } from 'lucide-react';
import { uploadMedia, useVoiceRecorder, canRecord, mmss, MAX_RECORD_SECONDS } from '../lib/media';

/**
 * <MediaPicker onAdd={(media) => …} allowImages allowAudio disabled />
 * media = { url, kind } after a successful upload.
 */
export default function MediaPicker({ onAdd, allowImages = true, allowAudio = true, disabled = false, compact = false }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file) => {
    setBusy(true);
    try { onAdd(await uploadMedia(file)); }
    catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  const rec = useVoiceRecorder(upload);

  const startRecording = async () => {
    try { await rec.start(); }
    catch { toast.error('Allow microphone access in your browser to record a voice note.'); }
  };

  const accept = [allowImages && 'image/jpeg,image/png,image/webp,image/gif', allowAudio && 'audio/*'].filter(Boolean).join(',');
  const btn = clsx('grid shrink-0 place-items-center rounded-full hover:bg-mist disabled:opacity-40', compact ? 'size-10' : 'size-11');

  if (rec.recording) {
    return (
      <div className="flex items-center gap-2 rounded-full bg-sindoor-soft px-3 py-1.5 text-sm text-sindoor" role="status">
        <span className="size-2.5 animate-pulse rounded-full bg-sindoor" aria-hidden="true" />
        <span className="num font-semibold">{mmss(rec.seconds)}</span>
        <span className="hidden text-xs sm:inline">/ {mmss(MAX_RECORD_SECONDS)}</span>
        <button type="button" className="ml-1 grid size-8 place-items-center rounded-full bg-sindoor text-white" onClick={rec.stop} aria-label="Stop and attach recording">
          <Square size={13} fill="currentColor" />
        </button>
        <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-white" onClick={rec.cancel} aria-label="Discard recording">
          <X size={15} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center">
      <input ref={input} type="file" accept={accept} className="sr-only" tabIndex={-1}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} />
      {busy ? <span className={btn}><Loader2 size={19} className="animate-spin" aria-label="Uploading" /></span> : (
        <>
          <button type="button" className={btn} disabled={disabled} onClick={() => input.current?.click()}
            aria-label={allowAudio && allowImages ? 'Attach a photo or audio file' : allowImages ? 'Add a photo' : 'Add an audio file'} title="Photo or audio file">
            <ImagePlus size={19} aria-hidden="true" />
          </button>
          {allowAudio && canRecord() && (
            <button type="button" className={btn} disabled={disabled} onClick={startRecording} aria-label="Record a voice note" title="Record a voice note">
              <Mic size={19} aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Small preview of an attached file, with a remove button. */
export function MediaChip({ media, onRemove }) {
  return (
    <div className="relative inline-flex items-center gap-2 rounded-2xl bg-white p-1.5 pr-9 shadow-sm">
      {media.kind === 'image'
        ? <img src={media.url} alt="Attached photo" className="size-14 rounded-xl object-cover" />
        : <audio src={media.url} controls preload="metadata" className="h-10 w-56" aria-label="Attached voice note" />}
      <button type="button" onClick={onRemove} aria-label="Remove attachment"
        className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-ink text-white"><X size={13} /></button>
    </div>
  );
}

/** How a sent photo or voice note looks inside a message or review. */
export function MediaView({ url, kind, className }) {
  if (kind === 'audio') return <audio src={url} controls preload="metadata" className={clsx('w-64 max-w-full', className)} aria-label="Voice note" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className={clsx('block overflow-hidden rounded-2xl', className)}>
      <img src={url} alt="Shared photo" loading="lazy" className="max-h-72 w-full max-w-xs object-cover" />
    </a>
  );
}
