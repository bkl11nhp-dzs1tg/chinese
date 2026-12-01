// Phát âm (mục 9.6): giọng đọc của máy (speechSynthesis); máy không đọc được thì phát giọng đọc trực tuyến.
//
// Lưu ý iPhone (Safari):
// - Lần đọc đầu phải nằm ngay trong thao tác chạm: không được "await" trước speechSynthesis.speak().
// - Chỉ touchend / click được tính là thao tác (pointerdown, touchstart thì không).
// - Danh sách giọng thường rỗng lúc đầu và không báo "voiceschanged".
// - Gạt chế độ im lặng làm mất tiếng Web Audio / giọng đọc: khai báo audioSession kiểu "playback".

/** Các tốc độ đọc cho người học chọn (0.5× – 2×). */
export const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const ua = globalThis.navigator?.userAgent || '';
const IOS = /iphone|ipad|ipod/i.test(ua) || (globalThis.navigator?.platform === 'MacIntel' && globalThis.navigator?.maxTouchPoints > 1);

let voices = [];
const refreshVoices = () => { try { const v = speechSynthesis.getVoices(); if (v.length) voices = v; } catch { /* bỏ qua */ } return voices; };

let voicesReady;
function loadVoices() {
  if (!ttsSupported()) return Promise.resolve([]);
  if (refreshVoices().length) return Promise.resolve(voices);
  voicesReady ||= new Promise((resolve) => {
    let n = 0;
    const done = () => { clearInterval(t); resolve(refreshVoices()); };
    const t = setInterval(() => { if (refreshVoices().length || ++n > 12) done(); }, 250);
    speechSynthesis.addEventListener?.('voiceschanged', () => { if (refreshVoices().length) done(); });
  });
  return voicesReady;
}

const zhVoices = () => refreshVoices().filter((v) => /^zh[-_](CN|Hans)/i.test(v.lang) || /^cmn/i.test(v.lang));
// Giọng "vui" của iOS (Eddy, Flo, Grandma…) đọc tiếng Trung kém: xếp sau cùng.
const NOVELTY = /Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley/i;
function pickVoice() {
  const zh = zhVoices();
  return zh.find((v) => /Xiaoxiao|Yunxi|Google|Tingting|Ting-Ting|婷婷|Lilian|Yue/i.test(v.name)) || zh.find((v) => !NOVELTY.test(v.name)) || zh[0] || voices.find((v) => /^zh/i.test(v.lang)) || null;
}

export async function chineseVoice() {
  await loadVoices();
  return pickVoice();
}

export function ttsSupported() {
  return 'speechSynthesis' in globalThis && 'SpeechSynthesisUtterance' in globalThis;
}

// Giọng nữ/nam: dùng giọng riêng nếu máy có (Edge/Windows: Xiaoxiao, Yunxi…; iOS: Tingting…),
// không có thì dùng cùng một giọng nhưng đổi cao độ để vẫn phân biệt được hai người nói.
const FEMALE = /Xiaoxiao|Xiaoyi|Xiaohan|Xiaomo|Xiaoxuan|Xiaorui|Huihui|Yaoyao|Tingting|Meijia|Sinji|Lili|female|女/i;
const MALE = /Yunxi|Yunyang|Yunjian|Yunfeng|Yunhao|Yunze|Kangkang|Liang|male|男/i;
function pickGender(gender) {
  const isFemale = (v) => FEMALE.test(v.name);
  const isMale = (v) => MALE.test(v.name) && !/female/i.test(v.name);
  return zhVoices().find(gender === 'male' ? isMale : isFemale) || null;
}
export async function genderVoice(gender) {
  await loadVoices();
  return pickGender(gender);
}

// ---------------------------------------------------------------- giọng đọc trực tuyến (dự phòng)
const ONLINE = [
  (t) => `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=zh-CN&q=${encodeURIComponent(t)}`,
  (t) => `https://dict.youdao.com/dictvoice?le=zh&audio=${encodeURIComponent(t)}`,
];
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let player = null; // một thẻ <audio> dùng chung, được mở khóa ở lần chạm đầu
function getPlayer() {
  if (!player && typeof Audio !== 'undefined') { player = new Audio(); player.preload = 'auto'; player.setAttribute('playsinline', ''); }
  return player;
}

function playOnline(text, rate, my, onEnd, k = 0) {
  const a = getPlayer();
  if (my !== token) return;
  if (!a || k >= ONLINE.length || navigator.onLine === false) { onEnd?.(); return; }
  let moved = false;
  const next = () => { if (!moved) { moved = true; playOnline(text, rate, my, onEnd, k + 1); } };
  a.onended = () => { if (my === token) onEnd?.(); };
  a.onerror = next;
  a.src = ONLINE[k](text);
  a.playbackRate = Math.max(0.5, Math.min(2, rate));
  a.preservesPitch = true;
  a.play().catch((e) => { if (e?.name === 'NotAllowedError') { moved = true; onEnd?.(); } else next(); });
}

// ---------------------------------------------------------------- đọc
let token = 0;
let keep = null; // giữ tham chiếu câu đang đọc: Chrome có thể dọn mất và không báo onend
let synthBroken = 0; // số lần giọng máy im lặng liên tiếp

/** Dừng mọi tiếng đang đọc. */
export function stopSpeak() {
  token++;
  try { if (ttsSupported()) speechSynthesis.cancel(); } catch { /* bỏ qua */ }
  if (player && !player.paused) player.pause();
}
export const isSpeaking = () => (ttsSupported() && (speechSynthesis.speaking || speechSynthesis.pending)) || !!(player && !player.paused && !player.ended && player.src !== SILENT);

/**
 * Đọc một câu tiếng Trung. speak(text, rate, { gender: 'female'|'male', onEnd, isCancelled }).
 * Gọi thẳng speechSynthesis.speak() trong cùng lượt chạy (không await) để iPhone không chặn.
 */
export function speak(text, rate = 1, { gender = null, onEnd = null, isCancelled = null } = {}) {
  if (!text) { onEnd?.(); return Promise.resolve(false); }
  const busy = ttsSupported() && (speechSynthesis.speaking || speechSynthesis.pending);
  stopSpeak();
  const my = token;
  let ended = false;
  const end = () => { if (!ended) { ended = true; onEnd?.(); } };
  const cancelled = () => my !== token || isCancelled?.();
  if (!ttsSupported() || synthBroken >= 2) { playOnline(text, rate, my, end); return Promise.resolve(false); }

  const go = () => {
    if (cancelled()) { end(); return false; }
    let voice = gender ? pickGender(gender) : null;
    let exact = !!voice;
    if (!voice && gender) {
      // Không có giọng nam/nữ rõ ràng: nếu máy có ≥2 giọng tiếng Trung thì mỗi người một giọng.
      const zh = zhVoices().filter((v) => !NOVELTY.test(v.name));
      if (zh.length >= 2) { voice = gender === 'male' ? zh[1] : zh[0]; exact = false; }
    }
    voice ||= pickVoice();
    // Máy có danh sách giọng nhưng không có giọng tiếng Trung: đọc trực tuyến.
    if (!voice && voices.length && navigator.onLine !== false) { playOnline(text, rate, my, end); return false; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    if (voice) { u.voice = voice; u.lang = voice.lang.replace('_', '-'); }
    u.rate = rate;
    if (gender && !exact) { u.pitch = gender === 'male' ? 0.5 : 1.45; if (gender === 'male') u.rate = rate * 0.95; }
    let started = false;
    u.onstart = () => { started = true; synthBroken = 0; };
    u.onend = end;
    u.onerror = (e) => {
      if (my !== token || ['canceled', 'interrupted'].includes(e.error)) { end(); return; }
      if (!started) { clearTimeout(guard); playOnline(text, rate, my, end); } else end();
    };
    keep = u;
    try { speechSynthesis.resume(); } catch { /* bỏ qua */ }
    speechSynthesis.speak(u);
    // Giọng máy không chịu đọc (hay gặp trên iPhone): chuyển sang giọng trực tuyến.
    const guard = setTimeout(() => {
      if (started || my !== token || ended) return;
      if (navigator.onLine === false) return;
      synthBroken++;
      u.onend = u.onerror = null;
      try { speechSynthesis.cancel(); } catch { /* bỏ qua */ }
      playOnline(text, rate, my, end);
    }, IOS ? 1500 : 3000);
    return !!voice;
  };
  // Vừa cancel() khi đang đọc: chờ một nhịp (nhiều trình duyệt nuốt câu đọc ngay sau cancel).
  if (busy) return new Promise((r) => setTimeout(() => r(go()), 60));
  return Promise.resolve(go());
}

// ---------------------------------------------------------------- mở khóa âm thanh
/** Kiểu âm thanh của trang (iOS ≥ 16.4): 'playback' phát cả khi gạt im lặng; 'play-and-record' khi dùng micro. */
export function setAudioMode(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* bỏ qua */ }
}

let onUnlock = [];
/** Việc cần làm trong lần chạm đầu (vd. mở AudioContext). */
export const onAudioUnlock = (fn) => { onUnlock.push(fn); };

/** Gọi lúc mở app: tải sẵn danh sách giọng và mở khóa âm thanh ở lần chạm đầu tiên. */
export function primeSpeech() {
  if (ttsSupported()) loadVoices();
  const EVENTS = ['touchend', 'click', 'keydown'];
  const unlock = () => {
    EVENTS.forEach((e) => window.removeEventListener(e, unlock, true));
    setAudioMode('playback');
    for (const fn of onUnlock) { try { fn(); } catch { /* bỏ qua */ } }
    const a = getPlayer();
    if (a && !a.src) { a.src = SILENT; a.play().catch(() => {}); }
    if (ttsSupported() && !speechSynthesis.speaking) {
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        u.lang = 'zh-CN';
        speechSynthesis.speak(u);
      } catch { /* bỏ qua */ }
    }
  };
  EVENTS.forEach((e) => window.addEventListener(e, unlock, { capture: true, passive: true }));
  // Quay lại app: iPhone có thể treo hàng đợi giọng đọc.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !IOS || !ttsSupported()) return;
    try { speechSynthesis.cancel(); } catch { /* bỏ qua */ }
    synthBroken = 0;
  });
}
