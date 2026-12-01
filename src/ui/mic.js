// Nút micro nhấn giữ: giữ để nói, thả ra thì nhận dạng. Chạm nhanh một cái = bật, chạm lần nữa = dừng.
// Máy không nhận dạng được giọng nói (vd app đã cài trên iPhone): chuyển sang ghi âm để nghe lại giọng mình.

import { h } from './dom.js';
import { icon } from './icons.js';
import { stopSpeak, setAudioMode } from './speech.js';

const Rec = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const TAP_MS = 350;
let recBroken = false; // đã biết máy này không nhận dạng được: lần sau ghi âm luôn

const ERR = {
  'not-allowed': 'Chưa cho phép dùng micro',
  'audio-capture': 'Không tìm thấy micro',
  'no-speech': 'Chưa nghe thấy tiếng',
  network: 'Nhận dạng cần có mạng',
};

/**
 * @param {object} o
 * @param {(alts:string[])=>void} o.onResult  các cách máy nghe được (tốt nhất trước)
 * @param {(url:string)=>void} o.onRecord     bản ghi âm (khi máy không nhận dạng được)
 * @param {(msg:string)=>void} [o.onFail]
 */
export function holdMic({ onResult, onRecord, onFail }) {
  const label = h('span', { class: 'mic-label' }, 'Giữ để nói');
  const live = h('div', { class: 'mic-live han', lang: 'zh-CN', 'aria-live': 'polite' });
  const btn = h('button', { class: 'btn primary mic-btn', type: 'button', 'aria-label': 'Giữ để nói' }, icon('mic'));
  const el = h('div', { class: 'mic-hold' }, live, btn, label);
  let session = null;
  let downAt = 0;
  let sticky = false; // đang nghe ở kiểu chạm bật / chạm tắt
  let dead = false;
  let needClick = false; // iPhone từ chối mở micro lúc mới chạm: mở lại ở sự kiện click

  const paint = (state, text) => {
    btn.classList.toggle('listening', state === 'on');
    btn.classList.toggle('busy', state === 'busy');
    label.textContent = text || { on: 'Đang nghe', busy: 'Đang nhận dạng', idle: 'Giữ để nói' }[state];
  };

  function begin() {
    if (session || dead) return;
    stopSpeak();
    setAudioMode('play-and-record');
    live.textContent = '';
    const R = Rec();
    session = R && !recBroken ? listen(R) : record();
  }
  function end() {
    if (!session) return;
    sticky = false;
    session.stop();
  }
  function finish(fn) {
    session = null;
    sticky = false;
    setAudioMode('playback');
    if (!dead) { paint('idle'); fn?.(); }
  }

  // ---------- nhận dạng
  function listen(R) {
    const rec = new R();
    rec.lang = 'zh-CN';
    rec.continuous = true;      // không tự ngắt khi ngừng giữa câu: chỉ dừng lúc thả tay
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    let finals = [];
    let interim = '';
    let error = null;
    let started = false, wantStop = false, done = false, timer = null;
    rec.onstart = () => { started = true; paint('on'); if (wantStop) rec.stop(); };
    rec.onresult = (e) => {
      finals = []; interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finals.push([...r].map((a) => a.transcript)); else interim += r[0].transcript;
      }
      live.textContent = finals.map((f) => f[0]).join('') + interim;
    };
    rec.onerror = (e) => { error = e.error; };
    const close = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const best = finals.map((f) => f[0]).join('') + interim;
      const alts = new Set([best]);
      // Chrome Android đôi khi gửi các kết quả chồng nhau ("我" "我去" "我去学校"): thử cả kết quả cuối.
      if (finals.length > 1) alts.add(finals.at(-1)[0]);
      if (finals.length === 1) finals[0].forEach((a) => alts.add(a + interim));
      alts.delete('');
      finish(() => {
        if (alts.size) { onResult([...alts]); return; }
        if (error === 'not-allowed' && downAt && !needClick) { needClick = true; return; }
        if (error === 'service-not-allowed' || error === 'language-not-supported' || (error === 'not-allowed' && isStandaloneIOS())) {
          recBroken = true;
          label.textContent = 'Giữ để ghi âm';
          return;
        }
        onFail?.(ERR[error] || 'Chưa nghe thấy tiếng');
      });
    };
    rec.onend = close;
    paint('busy', 'Đang mở micro');
    try { rec.start(); } catch { error = 'audio-capture'; setTimeout(close); }
    return {
      stop() {
        if (done || wantStop) return;
        wantStop = true;
        paint('busy');
        // Chờ thêm một nhịp để không mất âm cuối; máy không báo kết thúc thì tự đóng.
        setTimeout(() => { if (started) { try { rec.stop(); } catch { close(); } } }, 250);
        timer = setTimeout(() => { try { rec.abort(); } catch { /* bỏ qua */ } close(); }, 3500);
      },
      abort() { done = true; clearTimeout(timer); try { rec.abort(); } catch { /* bỏ qua */ } },
    };
  }

  // ---------- ghi âm
  function record() {
    let mr = null, stream = null, wantStop = false, dropped = false;
    const chunks = [];
    const release = () => stream?.getTracks().forEach((t) => t.stop());
    paint('busy', 'Đang mở micro');
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) throw new Error('no-recorder');
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (dropped) return release();
        mr = new MediaRecorder(stream);
        mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        mr.onstop = () => {
          release();
          if (dropped) return;
          const size = chunks.reduce((n, c) => n + c.size, 0);
          finish(() => (size > 800 ? onRecord(URL.createObjectURL(new Blob(chunks, { type: mr.mimeType }))) : onFail?.('Chưa nghe thấy tiếng')));
        };
        mr.start();
        paint('on', 'Đang ghi âm');
        if (wantStop) mr.stop();
      } catch (e) {
        release();
        if (!dropped) finish(() => onFail?.(e.name === 'NotAllowedError' ? ERR['not-allowed'] : e.message === 'no-recorder' ? 'Máy không hỗ trợ micro' : ERR['audio-capture']));
      }
    })();
    return {
      stop() { wantStop = true; if (mr?.state === 'recording') setTimeout(() => mr.state === 'recording' && mr.stop(), 200); },
      abort() { dropped = true; try { mr?.stop(); } catch { /* bỏ qua */ } release(); },
    };
  }

  // ---------- nhấn giữ / chạm
  btn.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
    if (sticky) { downAt = 0; end(); return; }
    downAt = Date.now();
    begin();
  });
  btn.addEventListener('pointerup', () => {
    if (!downAt) return;
    const held = Date.now() - downAt;
    downAt = 0;
    if (held < TAP_MS) { sticky = !!session; return; } // chạm nhanh: nghe tiếp tới khi chạm lần nữa
    end();
  });
  btn.addEventListener('pointercancel', () => { if (downAt) { downAt = 0; end(); } });
  // iPhone chỉ coi "click" là thao tác thật: nếu mở micro lúc chạm bị từ chối thì mở lại ở đây.
  btn.addEventListener('click', (e) => {
    if (needClick && !session) { begin(); sticky = true; return; }
    if (e.detail === 0) { if (session) end(); else { begin(); sticky = true; } } // bàn phím
  });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  if (recBroken || !Rec()) label.textContent = 'Giữ để ghi âm';

  return { el, destroy() { dead = true; session?.abort(); session = null; setAudioMode('playback'); } };
}

const isStandaloneIOS = () => navigator.standalone === true;
