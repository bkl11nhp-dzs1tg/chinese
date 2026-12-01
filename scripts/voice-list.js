// Liệt kê mọi từ / câu app có thể đọc → JSON (bước 1 của việc tạo file tiếng, xem scripts/build-voice.py).
// Chạy: node scripts/voice-list.js <file ra>
import { readFileSync, writeFileSync } from 'node:fs';
import { voiceText, voiceKey } from '../src/core/voice-key.js';
import { buildDictionary, segmentSentence } from '../src/core/segment.js';
import { charPinyin } from '../src/core/pinyin-text.js';

const pack = JSON.parse(readFileSync(new URL('../data/pack.json', import.meta.url), 'utf8'));
const dict = buildDictionary(pack.cards);
const items = new Map();
const add = (raw, { pinyin = null, male = false, word = false } = {}) => {
  const text = voiceText(raw);
  if (!/[㐀-鿿]/.test(text) || [...text].length > 60 || /[A-Za-z]{3}/.test(text)) return;
  const key = voiceKey(raw, male);
  const old = items.get(key);
  if (old && (old.text !== text || old.male !== male)) throw new Error(`Trùng mã: ${old.text} / ${text}`);
  if (old) return;
  items.set(key, { key, text, say: String(raw).replace(/（.*?）|\(.*?\)/g, ''), male, word, pinyin, chars: charPinyin(text) });
};
const sentence = (zh, speaker) => {
  if (!zh) return;
  add(zh);
  if (speaker) add(zh, { male: true });
  for (const t of segmentSentence(zh, dict)) if (t.word) add(t.text, { word: true });
};
for (const c of pack.cards) { add(c.hanzi, { pinyin: c.pinyin, word: true }); if (c.example) sentence(c.example); }
for (const l of pack.lessons) {
  add(l.title);
  for (const t of l.texts || []) for (const ln of t.lines) sentence(ln.zh, ln.speaker);
  for (const g of l.grammar_points || []) { for (const e of g.examples || []) sentence(e.zh); if (g.example) sentence(g.example); }
  for (const e of [...(l.exercises || [])]) {
    if (e.type === 'reorder' && Array.isArray(e.answer)) { add(e.answer.join('')); e.answer.forEach((w) => add(w, { word: true })); }
    for (const o of e.options || []) if (/^[㐀-鿿]{1,8}$/.test(o)) add(o, { word: true });
  }
}
for (const r of pack.readings) for (const p of r.paragraphs || []) for (const s of p.sentences || []) sentence(s.hanzi, s.speaker);
for (const w of ['谢谢', '学习', '你好']) add(w, { word: true });
const out = [...items.values()];
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`${out.length} mục (${out.filter((x) => x.word).length} từ, ${out.filter((x) => x.male).length} giọng nam), ${out.reduce((n, x) => n + x.text.length, 0)} chữ`);
