// Nút "Đăng nhập bằng Google" (Google Identity Services). Chỉ tải khi đã cấu hình VITE_GOOGLE_CLIENT_ID.

import { h } from '../../ui/dom.js';
import { googleClientId } from '../../sync.js';

let loading = null;
function loadGsi() {
  return (loading ||= new Promise((resolve, reject) => {
    if (globalThis.google?.accounts?.id) { resolve(globalThis.google.accounts.id); return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve(globalThis.google.accounts.id);
    s.onerror = () => { loading = null; s.remove(); reject(new Error('Không tải được đăng nhập Google.')); };
    document.head.append(s);
  }));
}

// Google chỉ cho gọi initialize một lần: nút hiện gần nhất nhận kết quả.
let handler = null;
let ready = false;

/** Ô chứa nút Google, hoặc null khi chưa cấu hình. onCredential(idToken). */
export function googleButton(onCredential, { text = 'signin_with', iconOnly = false } = {}) {
  const clientId = googleClientId();
  if (!clientId) return null;
  const slot = h('div', { class: 'g-slot' });
  loadGsi().then((id) => {
    if (!ready) { id.initialize({ client_id: clientId, callback: (r) => handler?.(r.credential), ux_mode: 'popup' }); ready = true; }
    handler = onCredential;
    id.renderButton(slot, iconOnly
      ? { type: 'icon', theme: 'outline', size: 'large', shape: 'circle', locale: 'vi' }
      : { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text, locale: 'vi', width: 240 });
  }).catch(() => slot.closest('.g-wrap')?.remove());
  return slot;
}
