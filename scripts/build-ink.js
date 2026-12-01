// Tạo src/features/ink/ink-data.json: đường tâm các nét của chữ Hán (để nhận dạng chữ viết tay offline).
// Chữ: mọi chữ trong từ vựng, bài khóa, bài đọc + 3755 chữ thông dụng (GB2312 cấp 1).
// Nguồn: hanzi-writer-data (Arphic Public License).
// Chạy: node scripts/build-ink.js <thư mục package của hanzi-writer-data>
// Mã hóa: { chữ: "nét|nét…" }, mỗi nét 6 điểm, mỗi tọa độ 0–63 là một ký tự.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resampleStroke, INK_ALPHABET, STROKE_POINTS } from '../src/core/ink.js';

const dir = process.argv[2];
const chars = new Set();
const gb = new TextDecoder('gb18030');
for (let r = 0xb0; r <= 0xd7; r++) for (let c = 0xa1; c <= 0xfe; c++) { const ch = gb.decode(new Uint8Array([r, c])); if (/^[㐀-鿿]$/.test(ch)) chars.add(ch); }
const pack = readFileSync(new URL('../data/pack.json', import.meta.url), 'utf8');
for (const ch of pack) if (/[㐀-鿿]/.test(ch)) chars.add(ch);

const out = {};
const missing = [];
for (const ch of [...chars].sort()) {
  const f = `${dir}/${ch}.json`;
  if (!existsSync(f)) { missing.push(ch); continue; }
  const { medians } = JSON.parse(readFileSync(f, 'utf8'));
  out[ch] = medians.map((m) => resampleStroke(m.map(([x, y]) => [x, 900 - y]), STROKE_POINTS)
    .map(([x, y]) => [x, y].map((v) => INK_ALPHABET[Math.max(0, Math.min(63, Math.round(v / 16)))]).join('')).join('')).join('|');
}
mkdirSync(new URL('../src/features/ink/', import.meta.url), { recursive: true });
const text = JSON.stringify(out);
writeFileSync(new URL('../src/features/ink/ink-data.json', import.meta.url), text);
console.log(`${Object.keys(out).length} chữ, ${(text.length / 1024).toFixed(0)} KB; thiếu ${missing.length}: ${missing.join('')}`);
