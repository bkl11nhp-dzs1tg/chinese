import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRecognizer, decodeStrokes } from '../src/core/ink.js';
import { gradeSpeechSound } from '../src/core/practice.js';
import { mulberry32 } from '../src/core/exercises.js';
import { isInApp } from '../src/install.js';

const data = JSON.parse(readFileSync('src/features/ink/ink-data.json', 'utf8'));
const R = createRecognizer(data);
const vocab = [...new Set([...['1', '2'].map((n) => readFileSync(`data/vocab/hanngu${n}.csv`, 'utf8')).join('').split('\n').map((l) => l.split(',')[1] || '').join('')].filter((c) => /[㐀-鿿]/.test(c)))];

/** Viết tay giả lập: xô lệch và rung từng nét. */
function scribble(ch, rand) {
  const g = () => (rand() + rand() + rand() - 1.5) * 1.6;
  return decodeStrokes(data[ch]).map((s) => { const dx = g() * 1.6, dy = g() * 1.6; return s.map(([x, y]) => [x * 1.15 + dx + g() * 0.5 + y * 0.06, y * 0.92 + dy + g() * 0.5]); });
}

describe('nhận dạng chữ viết', () => {
  it('có đủ mọi chữ trong từ vựng', () => {
    expect(vocab.filter((c) => !R.has(c))).toEqual([]);
  });
  it('viết đúng: chấp nhận trên 97%', () => {
    const rand = mulberry32(5);
    const bad = vocab.filter((c) => !R.check(scribble(c, rand), c).ok);
    expect(bad.length / vocab.length).toBeLessThan(0.03);
  });
  it('viết ra chữ khác hẳn thì phát hiện; chữ gần giống phát hiện phần lớn', () => {
    const rand = mulberry32(9);
    for (const [w, t] of ['大好', '书水', '我你', '学校', '一人']) expect(R.check(scribble(w, rand), t).ok, w + t).toBe(false);
    let hit = 0, n = 0;
    for (const [w, t] of ['天大', '大天', '日目', '我找', '买卖', '土王', '木本', '你们', '左右', '请清', '喝渴', '田由']) for (let i = 0; i < 5; i++) { n++; if (!R.check(scribble(w, rand), t).ok) hit++; }
    expect(hit / n).toBeGreaterThan(0.85);
  });
  it('đảo thứ tự nét vẫn nhận ra; báo số nét; nét vẽ bậy thì không', () => {
    const r = R.check([...scribble('学', mulberry32(2))].reverse(), '学');
    expect(r).toMatchObject({ ch: '学', ok: true, strokes: 8, expected: 8 });
    expect(R.check([[[0, 0], [50, 60], [3, 50], [60, 2], [10, 60]]], '学').ok).toBe(false);
    expect(R.check([], '学')).toBe(null);
    expect(R.check([[[1, 1]]], '學學')).toBe(null);
  });
});

describe('chấm nói theo âm', () => {
  it('chữ đồng âm vẫn đúng, khác thanh thì sai', () => {
    expect(gradeSpeechSound(['tā', 'shì', 'lǎo', 'shī'], ['tā', 'shì', 'lǎo', 'shī', ''])).toBe(true);
    expect(gradeSpeechSound(['mǎi'], ['mài'])).toBe(false);
    expect(gradeSpeechSound([], ['mài'])).toBe(false);
  });
});

describe('cài app', () => {
  it('nhận ra trình duyệt nhúng (Zalo, Facebook…) trên iPhone', () => {
    const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    expect(isInApp(safari)).toBe(false);
    expect(isInApp(safari.replace('Version/18.0', 'CriOS/130.0'))).toBe(false);
    expect(isInApp('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Zalo/1')).toBe(true);
    expect(isInApp('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS]')).toBe(true);
  });
});
