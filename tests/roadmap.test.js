import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TRACKS, MINUTES, SKILL_MIN, buildRoadmap, lessonSteps, rankSkills, stepDone, swapSkill } from '../src/core/roadmap.js';
import { SKILLS } from '../src/core/practice.js';
import { translateSentences, grammarFor } from '../src/core/translate-set.js';
import { buildPictureSet, confusable, picOf } from '../src/core/pictures.js';
import { mulberry32 } from '../src/core/exercises.js';

const NOW = 1_800_000_000_000;
const lesson = { id: 'L05', unit: 5, texts: [{ lines: Array(10).fill({}) }] };
const st = { total: 20, learned: 0, recall_best: null, best_score: null, test_best: null };
const ls = lessonSteps(lesson, st, null, { pictures: 8, sentences: 6 });
const ranked = rankSkills([], NOW);

describe('lộ trình', () => {
  it('các bước còn lại của bài theo thứ tự; bước đã làm thì bỏ', () => {
    expect(ls.map((s) => s.key)).toEqual(['words', 'picture', 'recall', 'read', 'qa', 'translate', 'exercise', 'test']);
    const part = lessonSteps(lesson, { ...st, learned: 20, recall_best: 0.8 }, { picture_best: 0.9 }, { readFinished: true, pictures: 8, sentences: 6 });
    expect(part.map((s) => s.key)).toEqual(['qa', 'translate', 'exercise', 'test']);
  });
  it('mọi kiểu × thời lượng: có bước, không trùng kỹ năng, tổng phút gần mục tiêu', () => {
    for (const t of TRACKS) for (const m of MINUTES) {
      const r = buildRoadmap({ track: t.id, minutes: m, due: 12, lessons: ls, ranked });
      expect(r.length).toBeGreaterThan(1);
      const keys = r.filter((s) => s.kind !== 'lesson').map((s) => s.key);
      expect(new Set(keys).size).toBe(keys.length);
      const sum = r.reduce((n, s) => n + s.min, 0);
      expect(sum).toBeLessThanOrEqual(m + 8);
      if (t.id === 'mix') expect(r.some((s) => s.kind === 'lesson')).toBe(true);
      if (t.id === 'mix' && m >= 20) expect(r.some((s) => s.kind === 'skill')).toBe(true);
      if (t.id === 'weak') expect(r.some((s) => s.kind === 'lesson')).toBe(false);
    }
  });
  it('hết bài vẫn lập được lộ trình; mọi kỹ năng có phút ước tính', () => {
    expect(buildRoadmap({ track: 'lesson', minutes: 20, ranked }).length).toBeGreaterThan(0);
    for (const s of SKILLS) expect(SKILL_MIN[s.id], s.id).toBeGreaterThan(0);
  });
  it('kỹ năng sai nhiều xếp trước kỹ năng đúng nhiều', () => {
    const ev = (a, q) => Array.from({ length: 6 }, () => ({ activity: a, quality: q, created_at: NOW - 1000 }));
    const r = rankSkills([...ev('practice-tones', 2), ...ev('practice-vocab', 4)], NOW);
    expect(r[0]).toBe('tones');
    expect(r.indexOf('vocab')).toBe(r.length - 1);
  });
  it('đánh dấu xong theo dữ liệu thật', () => {
    const skill = { kind: 'skill', key: 'listen', since: NOW };
    expect(stepDone(skill, { skillStats: { listen: { at: NOW - 1 } } })).toBe(false);
    expect(stepDone(skill, { skillStats: { listen: { at: NOW + 1 } } })).toBe(true);
    const words = ls[0];
    expect(stepDone(words, { lessonState: () => ({ st, p: null }) })).toBe(false);
    expect(stepDone(words, { lessonState: () => ({ st: { ...st, learned: 20 }, p: null }) })).toBe(true);
    expect(stepDone(ls.find((s) => s.key === 'translate'), { lessonState: () => ({ st, p: { translate_best: 0.5 } }) })).toBe(true);
    const cards = { kind: 'cards', target: 2, since: NOW };
    expect(stepDone(cards, { due: 9, dayEvents: [{ activity: 'review', created_at: NOW + 1 }, { activity: 'review', created_at: NOW + 2 }] })).toBe(true);
    expect(stepDone(cards, { due: 9, dayEvents: [{ activity: 'review', created_at: NOW - 1 }] })).toBe(false);
  });
  it('đổi kỹ năng không tạo trùng', () => {
    const r = buildRoadmap({ track: 'weak', minutes: 20, ranked });
    const s = swapSkill(r, r[0].id, ranked);
    expect(s[0].key).not.toBe(r[0].key);
    expect(new Set(s.map((x) => x.key)).size).toBe(s.length);
  });
});

describe('luyện dịch', () => {
  it('lấy câu hợp lệ của mọi bài, không trùng, 3–14 chữ, gắn ngữ pháp', () => {
    const load = (n) => JSON.parse(readFileSync(`data/lessons/L${String(n).padStart(2, '0')}.json`, 'utf8'));
    for (let n = 4; n <= 30; n++) {
      const list = translateSentences([load(n)]);
      expect(list.length, `L${n}`).toBeGreaterThanOrEqual(2);
      expect(new Set(list.map((x) => x.zh)).size).toBe(list.length);
      for (const x of list) { expect(x.vi).toBeTruthy(); expect(x.vi).not.toMatch(/^\(/); }
    }
    expect(grammarFor('你会说汉语吗？', [{ title: 'Câu hỏi với 吗' }, { title: '会, 能' }])).toBeTruthy();
    expect(grammarFor('我去', [{ title: 'Câu hỏi với 吗' }])).toBe(null);
  });
});

describe('nhìn hình', () => {
  const { words, icons } = JSON.parse(readFileSync('src/features/pictures/pics.json', 'utf8'));
  it('mọi từ trỏ tới icon có thật', () => {
    for (const [w, names] of Object.entries(words)) for (const n of names) expect(icons[n], `${w}: ${n}`).toBeTruthy();
  });
  it('hình giống nhau hoặc gần nghĩa không đặt chung câu', () => {
    expect(confusable(words, '蛋', '鸡蛋')).toBe(true);
    expect(confusable(words, '高兴', '快乐')).toBe(true);
    expect(confusable(words, '苹果', '飞机')).toBe(false);
    expect(picOf(words, '点')).toBeTruthy();
    const cards = Object.keys(words).map((hanzi, i) => ({ id: `c${i}`, hanzi, pinyin: 'x', meaning: `m${i}` }));
    for (let seed = 1; seed < 15; seed++) {
      const qs = buildPictureSet({ cards, pics: words, rand: mulberry32(seed), n: 10 });
      expect(qs.length).toBe(10);
      for (const q of qs) if (q.options) {
        expect(q.options).toContain(q.answer);
        for (const o of q.options) if (o !== q.answer) expect(confusable(words, o, q.answer)).toBe(false);
      }
    }
  });
  it('thiếu gói hình thì không tạo câu', () => {
    expect(buildPictureSet({ cards: [{ id: 'a', hanzi: '书', pinyin: 'shū', meaning: 'sách' }] })).toEqual([]);
  });
});
