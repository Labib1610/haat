// Photo + voice helpers shared by chat and reviews.
import { useEffect, useRef, useState } from 'react';
import { api } from './api';

export const MAX_RECORD_SECONDS = 120;

/** Upload one photo or audio file. Resolves to { url, kind: 'image' | 'audio' }. */
export async function uploadMedia(file) {
  const fd = new FormData();
  fd.append('file', file);
  return api.post('/uploads/media', fd);
}

/** The best audio format this browser can record (Chrome/Firefox: webm, Safari: mp4). */
function recordingType() {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
}

export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && recordingType() !== null);

/**
 * Voice recorder: const rec = useVoiceRecorder(onDone)
 * rec.start(), rec.stop(), rec.cancel(), rec.recording, rec.seconds
 * onDone(file) receives a File ready for uploadMedia().
 */
export function useVoiceRecorder(onDone) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef(null);
  const chunks = useRef([]);
  const timer = useRef(null);
  const cancelled = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;

  const cleanup = () => {
    clearInterval(timer.current);
    recorder.current?.stream.getTracks().forEach((t) => t.stop());
    recorder.current = null;
    setRecording(false);
  };

  async function start() {
    const type = recordingType();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); // throws if the user says no
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    chunks.current = [];
    cancelled.current = false;
    mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    mr.onstop = () => {
      const mime = (mr.mimeType || type || 'audio/webm').split(';')[0];
      const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
      const blob = new Blob(chunks.current, { type: mime });
      cleanup();
      if (!cancelled.current && blob.size > 0) done.current(new File([blob], `voice-${Date.now()}.${ext}`, { type: mime }));
    };
    recorder.current = mr;
    mr.start();
    setSeconds(0);
    setRecording(true);
    timer.current = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_RECORD_SECONDS) mr.state === 'recording' && mr.stop();
        return s + 1;
      });
    }, 1000);
  }

  const stop = () => recorder.current?.state === 'recording' && recorder.current.stop();
  const cancel = () => { cancelled.current = true; stop(); };

  useEffect(() => () => { cancelled.current = true; recorder.current?.state === 'recording' && recorder.current.stop(); clearInterval(timer.current); }, []);
  return { start, stop, cancel, recording, seconds };
}

export const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
