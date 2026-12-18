// "Recently viewed" lives in the browser only. Storage can be unavailable (private mode), so guard every call.
const KEY = 'haat:recent';

export function rememberProduct(id) {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]').filter((x) => x !== id);
    localStorage.setItem(KEY, JSON.stringify([id, ...list].slice(0, 12)));
  } catch { /* ignore */ }
}

export function recentProductIds() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
