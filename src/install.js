// Cài app (PWA). Android/máy tính: dùng hộp thoại cài của trình duyệt.
// iPhone không cho web tự cài: mở bảng hình chỉ đúng các nút cần bấm (Chia sẻ → Thêm vào MH chính).

import { h, toast } from './ui/dom.js';
import { icon } from './ui/icons.js';

let deferred = null;

export function initInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    window.dispatchEvent(new Event('install:changed'));
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    window.dispatchEvent(new Event('install:changed'));
  });
}

export const isStandalone = () => globalThis.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Trình duyệt nhúng trong Zalo, Facebook, Instagram…: không có nút thêm vào màn hình chính. */
export const isInApp = (ua = navigator.userAgent) => /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|TikTok|musical_ly|Messenger|MicroMessenger/i.test(ua)
  || (/iphone|ipad|ipod/i.test(ua) && !/Safari\//i.test(ua));
export const canInstall = () => !!deferred || (isIOS() && !isStandalone());

export async function promptInstall() {
  if (!deferred) {
    if (isIOS() && !isStandalone()) { iosSheet(); return 'shown'; }
    return 'unavailable';
  }
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  window.dispatchEvent(new Event('install:changed'));
  return outcome;
}

function iosSheet() {
  document.querySelector('.ios-install')?.remove();
  const step = (ics, label) => h('li', { class: 'ii-step' }, h('span', { class: 'ii-ics' }, ics), h('b', {}, label));
  const arrow = () => h('li', { class: 'ii-arrow', 'aria-hidden': 'true' }, icon('chevron'));
  const key = (name) => h('span', { class: 'ii-key' }, icon(name));
  const link = location.href.split('#')[0];
  const body = isInApp()
    ? [
      h('ol', { class: 'ii-steps' },
        step([key('link')], 'Sao chép link'), arrow(),
        step([key('compass')], 'Dán vào Safari')),
      h('button', { class: 'btn primary big block', type: 'button', onclick: async () => {
        try { await navigator.clipboard.writeText(link); toast('Đã sao chép'); } catch { window.prompt('', link); }
      } }, icon('link'), 'Sao chép link')]
    : [h('ol', { class: 'ii-steps' },
      step([key('share')], 'Chia sẻ'), arrow(),
      step([key('plusSquare')], 'Thêm vào MH chính'), arrow(),
      step([h('span', { class: 'ii-app' }, icon('logo'))], 'Thêm'))];
  const dlg = h('dialog', { class: 'ios-install', 'aria-label': 'Cài app lên iPhone' },
    h('div', { class: 'row between nowrap' }, h('h2', { style: { margin: 0 } }, 'Cài lên iPhone'),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Đóng', onclick: () => dlg.close() }, icon('close'))),
    body);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
