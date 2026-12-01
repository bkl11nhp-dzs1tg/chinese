// Nhận dạng chữ Hán viết tay (offline). Hàm thuần, không phụ thuộc DOM.
// Bước 1: đặc trưng hướng nét trên lưới 8×8 (không phụ thuộc thứ tự nét, chịu được viết nối) → chọn các chữ giống nhất.
// Bước 2: ghép từng nét viết với từng nét mẫu để phân biệt các chữ gần giống (大/太/犬, 未/末…).

export const INK_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const STROKE_POINTS = 6;
const CODE = new Map([...INK_ALPHABET].map((c, i) => [c, i]));

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Lấy n điểm cách đều trên một nét. */
export function resampleStroke(pts, n) {
  if (pts.length === 1) return Array.from({ length: n }, () => [...pts[0]]);
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); seg.push(d); total += d; }
  if (!total) return Array.from({ length: n }, () => [...pts[0]]);
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const t = (total * k) / (n - 1);
    while (i < seg.length - 1 && acc + seg[i] < t) acc += seg[i++];
    const f = seg[i] ? Math.min(1, (t - acc) / seg[i]) : 0;
    out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]);
  }
  return out;
}

/** "ABCD…|…" → [[[x,y]…]…] */
export const decodeStrokes = (s) => s.split('|').map((st) => {
  const pts = [];
  for (let i = 0; i + 1 < st.length; i += 2) pts.push([CODE.get(st[i]), CODE.get(st[i + 1])]);
  return pts;
});

/** Đưa chữ về khung 0–1: mỗi chiều co giãn riêng, trừ chữ rất dẹt (一, 丨, 二…) thì giữ tỉ lệ một phần. */
export function normalizeInk(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0, hh = y1 - y0;
  const big = Math.max(w, hh) || 1;
  // Chiều nhỏ được kéo giãn tối đa theo tỉ lệ; chữ càng dẹt càng giữ dáng.
  const span = (v) => { const r = v / big; return r < 0.35 ? big : v; };
  const sw = span(w), sh = span(hh);
  return strokes.map((s) => s.map(([x, y]) => [(x - x0 + (sw - w) / 2) / sw, (y - y0 + (sh - hh) / 2) / sh]));
}

const G = 8, D = 8;
/** Vector đặc trưng: độ dài nét theo 8 hướng trên lưới 8×8, làm mờ nhẹ, chuẩn hóa độ dài 1. */
export function inkFeature(norm) {
  const f = new Float32Array(G * G * D);
  for (const s of norm) {
    if (s.length === 1) continue;
    for (let i = 1; i < s.length; i++) {
      const [ax, ay] = s[i - 1], [bx, by] = s[i];
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 1e-6) continue;
      let ang = Math.atan2(by - ay, bx - ax);
      if (ang < 0) ang += 2 * Math.PI;
      const dpos = (ang / (2 * Math.PI)) * D;
      const d0 = Math.floor(dpos) % D, d1 = (d0 + 1) % D, dw = dpos - Math.floor(dpos);
      const n = Math.max(1, Math.ceil(len * 14));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const gx = (ax + (bx - ax) * t) * (G - 1), gy = (ay + (by - ay) * t) * (G - 1);
        const x = Math.max(0, Math.min(G - 1, Math.floor(gx))), y = Math.max(0, Math.min(G - 1, Math.floor(gy)));
        const fx = Math.max(0, Math.min(1, gx - x)), fy = Math.max(0, Math.min(1, gy - y));
        const w = len / n;
        for (const [xx, yy, q] of [[x, y, (1 - fx) * (1 - fy)], [x + 1, y, fx * (1 - fy)], [x, y + 1, (1 - fx) * fy], [x + 1, y + 1, fx * fy]]) {
          if (!q || xx >= G || yy >= G) continue;
          const at = (yy * G + xx) * D;
          f[at + d0] += w * q * (1 - dw);
          f[at + d1] += w * q * dw;
        }
      }
    }
  }
  const b = blur(f);
  let n = 0;
  for (let i = 0; i < b.length; i++) { b[i] = Math.sqrt(b[i]); n += b[i] * b[i]; }
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < b.length; i++) b[i] /= n;
  return b;
}

function blur(f) {
  const o = new Float32Array(f.length);
  const K = [0.25, 0.5, 0.25];
  const tmp = new Float32Array(f.length);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) for (let d = 0; d < D; d++) {
    let v = 0;
    for (let k = -1; k <= 1; k++) if (x + k >= 0 && x + k < G) v += K[k + 1] * f[(y * G + x + k) * D + d];
    tmp[(y * G + x) * D + d] = v;
  }
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) for (let d = 0; d < D; d++) {
    let v = 0;
    for (let k = -1; k <= 1; k++) if (y + k >= 0 && y + k < G) v += K[k + 1] * tmp[((y + k) * G + x) * D + d];
    o[(y * G + x) * D + d] = v;
  }
  return o;
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/** Chi phí ghép hai nét (0 = trùng). Viết ngược chiều bị phạt nhẹ. */
function strokeCost(a, b) {
  let f = 0, r = 0;
  const n = a.length;
  for (let i = 0; i < n; i++) { f += dist(a[i], b[i]); r += dist(a[i], b[n - 1 - i]); }
  return Math.min(f / n, r / n + 0.08);
}

/** Độ giống theo từng nét (0–1): ghép tham lam, nét thừa/thiếu bị phạt theo độ dài. */
function strokeSim(user, ref) {
  const pairs = [];
  user.forEach((u, i) => ref.forEach((r, j) => pairs.push([strokeCost(u.p, r.p), i, j])));
  pairs.sort((x, y) => x[0] - y[0]);
  const ui = new Set(), rj = new Set();
  let cost = 0, weight = 0;
  for (const [c, i, j] of pairs) {
    if (ui.has(i) || rj.has(j)) continue;
    ui.add(i); rj.add(j);
    const w = 0.15 + (user[i].len + ref[j].len) / 2;
    cost += Math.min(0.5, c) * w; weight += w;
  }
  user.forEach((u, i) => { if (!ui.has(i)) { const w = 0.15 + u.len; cost += 0.4 * w; weight += w; } });
  ref.forEach((r, j) => { if (!rj.has(j)) { const w = 0.15 + r.len; cost += 0.4 * w; weight += w; } });
  return weight ? Math.max(0, 1 - (cost / weight) * 2.4) : 0;
}

const prep = (norm) => norm.map((s) => {
  const p = resampleStroke(s, STROKE_POINTS);
  let len = 0;
  for (let i = 1; i < p.length; i++) len += dist(p[i - 1], p[i]);
  return { p, len };
});

/** Dựng bộ nhận dạng từ dữ liệu { chữ: "nét|nét" }. */
export function createRecognizer(data) {
  const chars = Object.keys(data);
  const norm = chars.map((ch) => normalizeInk(decodeStrokes(data[ch])));
  const feats = norm.map(inkFeature);
  const strokes = norm.map(prep);
  const index = new Map(chars.map((c, i) => [c, i]));

  /** → { list: [{ ch, score }] (giống nhất trước), strokes } */
  function rank(userStrokes, { top = 60, include = null } = {}) {
    const clean = userStrokes.filter((s) => s.length);
    if (!clean.length) return { list: [], strokes: 0 };
    const un = normalizeInk(clean);
    const uf = inkFeature(un);
    const us = prep(un);
    const coarse = feats.map((f, i) => [dot(uf, f) - Math.min(0.2, Math.abs(strokes[i].length - us.length) * 0.012), i]);
    coarse.sort((a, b) => b[0] - a[0]);
    const pick = coarse.slice(0, top);
    const inc = include != null ? index.get(include) : undefined;
    if (inc !== undefined && !pick.some(([, i]) => i === inc)) pick.push(coarse.find(([, i]) => i === inc));
    const list = pick.map(([c, i]) => ({ ch: chars[i], score: 0.5 * c + 0.5 * strokeSim(us, strokes[i]) }));
    list.sort((a, b) => b.score - a.score);
    return { list, strokes: us.length };
  }

  return {
    size: chars.length,
    has: (ch) => index.has(ch),
    strokeCount: (ch) => (index.has(ch) ? strokes[index.get(ch)].length : null),
    rank,
    /** Chữ viết có phải `target` không. → { ch, ok, strokes, expected } ; ch = null khi không nhận ra chữ nào. */
    check(userStrokes, target) {
      if (!index.has(target)) return null;
      const { list, strokes: n } = rank(userStrokes, { include: target });
      if (!list.length) return null;
      const best = list[0];
      const mine = list.find((x) => x.ch === target);
      const ok = mine.score >= MIN_SCORE && best.score - mine.score <= MARGIN;
      return { ch: ok ? target : best.score >= MIN_SCORE ? best.ch : null, ok, strokes: n, expected: strokes[index.get(target)].length };
    },
  };
}

/** Dưới mức này coi như không nhận ra chữ nào. */
export const MIN_SCORE = 0.48;
/** Chữ cần viết chỉ kém chữ giống nhất chừng này vẫn được tính (nét tay không bao giờ khớp tuyệt đối). */
export const MARGIN = 0.02;
