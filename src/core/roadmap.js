// Lộ trình gợi ý trong ngày: kết hợp các bước của bài đang học với luyện kỹ năng, theo thời lượng người học chọn. Hàm thuần.

import { SKILLS } from './practice.js';

export const TRACKS = [
  { id: 'mix', label: 'Kết hợp', icon: 'route' },
  { id: 'lesson', label: 'Theo bài', icon: 'lessons' },
  { id: 'weak', label: 'Kỹ năng yếu', icon: 'target' },
  { id: 'talk', label: 'Nghe – nói', icon: 'headphones' },
  { id: 'write', label: 'Đọc – viết', icon: 'pencil' },
];
export const MINUTES = [10, 20, 30, 45];

/** Phút ước tính cho một lượt luyện kỹ năng (≈ 10 câu). */
export const SKILL_MIN = { picture: 4, qa: 3, listen: 3, speak: 4, reading: 3, vocab: 3, tones: 3, typing: 3, sentence: 4, write: 6, translate: 8, compose: 7, parts: 3 };
const TRACK_SKILLS = {
  talk: ['picture', 'listen', 'speak', 'qa', 'tones', 'reading', 'vocab'],
  write: ['reading', 'write', 'translate', 'parts', 'sentence', 'compose', 'typing'],
};
/** Lượt ghi trong review_events tính cho từng kỹ năng. */
const ACTS = { qa: ['qa'], write: ['recall-write', 'recall-pinyin', 'recall-listen'], compose: ['practice-compose', 'recall-sentence'], parts: ['practice-parts', 'recall-compose'] };
export const skillActivities = (id) => ACTS[id] || [`practice-${id}`];

const DAY = 86_400_000;

/** Kỹ năng xếp từ cần luyện nhất: tỷ lệ đúng thấp (30 ngày), chưa luyện, lâu chưa luyện. */
export function rankSkills(events, now, ids = SKILLS.map((s) => s.id)) {
  const score = (id) => {
    const acts = skillActivities(id);
    let total = 0, ok = 0, last = 0;
    for (const e of events) {
      if (e.created_at < now - 30 * DAY || !acts.includes(e.activity)) continue;
      total++;
      if (e.quality >= 3) ok++;
      if (e.created_at > last) last = e.created_at;
    }
    return total ? ok / total - Math.min(7, (now - last) / DAY) * 0.03 : 0.55;
  };
  return ids.map((id, i) => ({ id, s: score(id), i })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.id);
}

/** Các bước chưa xong của một bài, theo thứ tự học. p: lesson_progress; st: lessonStatus. */
export function lessonSteps(lesson, st, p, { readFinished = false, threshold = 0.7, pictures = 0, sentences = 0 } = {}) {
  const id = encodeURIComponent(lesson.id);
  const steps = [];
  const add = (key, label, icon, min, href) => steps.push({ id: `${lesson.id}:${key}`, kind: 'lesson', key, lesson: lesson.id, label, sub: `Bài ${lesson.unit ?? ''}`, icon, min, href });
  const skillHref = (k) => `#/practice/${k}?scope=${id}&from=today`;
  const words = st.total - st.learned;
  const lines = (lesson.texts || []).reduce((n, t) => n + (t.lines?.length || 0), 0);
  if (words > 0) add('words', `Học ${words} từ mới`, 'cards', Math.max(2, Math.round((words * 20) / 60)), `#/session?lesson=${id}`);
  if (pictures >= 4 && p?.picture_best == null) add('picture', 'Học với hình ảnh', 'image', SKILL_MIN.picture, skillHref('picture'));
  if (st.total > 0 && st.recall_best == null) add('recall', 'Luyện nhớ & viết', 'pencil', 8, `#/recall/${id}`);
  if (lines && !readFinished) add('read', 'Bài khóa', 'lessons', Math.max(3, Math.round(lines * 0.35)), `#/read/${encodeURIComponent(`lesson:${lesson.id}`)}`);
  if (st.total > 0 && p?.qa_best == null) add('qa', 'Hỏi đáp', 'chat', SKILL_MIN.qa, skillHref('qa'));
  if (sentences >= 2 && p?.translate_best == null) add('translate', 'Luyện dịch', 'grid', SKILL_MIN.translate, skillHref('translate'));
  if (st.total > 0 && st.best_score == null) add('exercise', 'Luyện tập', 'target', 4, `#/exercise/${id}`);
  if (st.total > 0 && (st.test_best == null || st.test_best < threshold)) add('test', 'Kiểm tra cuối bài', 'trophy', 5, `#/test/${id}`);
  return steps;
}

const skillStep = (id) => {
  const s = SKILLS.find((x) => x.id === id);
  return { id: `skill:${id}`, kind: 'skill', key: id, label: s.label, sub: s.desc, icon: s.icon, min: SKILL_MIN[id] || 4, href: `#/practice/${id}?scope=upto&from=today` };
};

/**
 * @param {object} o
 * @param {string} o.track      mã trong TRACKS
 * @param {number} o.minutes    thời lượng mong muốn
 * @param {number} o.due        số thẻ đến hạn
 * @param {Array}  o.lessons    bước chưa xong của các bài, nối tiếp nhau (lessonSteps của bài đang học, bài kế…)
 * @param {Array<string>} o.ranked  kỹ năng xếp từ yếu nhất
 * @returns {Array} các bước { id, kind, key, label, sub, icon, min, href }
 */
export function buildRoadmap({ track = 'mix', minutes = 20, due = 0, lessons = [], ranked = [], games = true }) {
  const out = [];
  let left = minutes;
  const push = (s) => { out.push(s); left -= s.min; };
  if (due > 0) {
    // Ôn thẻ chiếm tối đa khoảng 1/3 thời lượng (10 giây một thẻ).
    const n = Math.min(due, 40, Math.max(6, Math.round((minutes * 60 * 0.35) / 10)));
    push({ id: 'cards', kind: 'cards', key: 'cards', label: `Ôn ${n} thẻ`, sub: 'Thẻ đến hạn', icon: 'repeat', min: Math.max(1, Math.round(n / 6)), target: n, href: '#/session?mode=review' });
  }
  const takeLesson = (budget) => {
    let used = 0;
    for (const s of lessons) {
      // Luôn có ít nhất một bước; bước sau chỉ nhận khi còn đủ (cho lố 2 phút).
      if (used > 0 && used + s.min > budget + 2) break;
      push(s);
      used += s.min;
      if (used >= budget) break;
    }
  };
  const takeSkills = (ids, max = Infinity) => {
    let n = 0;
    for (const id of ids) {
      if (n >= max || left < 2) break;
      if (out.some((s) => s.key === id)) continue;
      const s = skillStep(id);
      if (n > 0 && s.min > left + 2) continue;
      push(s);
      n++;
    }
  };
  if (track === 'lesson') { takeLesson(Math.max(4, left)); if (left >= 4) takeSkills(ranked, 2); }
  else if (track === 'weak') takeSkills(ranked);
  else if (TRACK_SKILLS[track]) takeSkills([...TRACK_SKILLS[track]].sort((a, b) => ranked.indexOf(a) - ranked.indexOf(b)));
  else { takeLesson(Math.max(4, left * 0.55)); takeSkills(ranked); }
  if (games && left >= 2) push({ id: 'game', kind: 'game', key: 'game', label: 'Trò chơi', sub: 'Chơi với từ đã học', icon: 'game', min: 2, href: '#/games' });
  return out;
}

/** Đổi một bước kỹ năng sang kỹ năng kế tiếp chưa có trong lộ trình. */
export function swapSkill(steps, stepId, ranked) {
  const i = steps.findIndex((s) => s.id === stepId && s.kind === 'skill');
  if (i < 0) return steps;
  const used = new Set(steps.map((s) => s.key));
  const at = ranked.indexOf(steps[i].key);
  const next = [...ranked.slice(at + 1), ...ranked.slice(0, Math.max(0, at))].find((id) => !used.has(id));
  return next ? steps.map((s, k) => (k === i ? { ...skillStep(next), since: s.since } : s)) : steps;
}

/** Bước đã xong chưa. lessonState(lessonId) → { st, p, readFinished, threshold }. step.since: lúc lập lộ trình. */
export function stepDone(step, { due = 0, dayEvents = [], skillStats = {}, dayStart = 0, lessonState = () => null }) {
  const since = step.since || dayStart;
  if (step.kind === 'cards') return due === 0 || dayEvents.filter((e) => e.activity === 'review' && e.created_at >= since).length >= step.target;
  if (step.kind === 'skill') return (skillStats[step.key]?.at || 0) >= since;
  if (step.kind === 'game') return dayEvents.some((e) => e.activity === 'game' && e.created_at >= since);
  const x = lessonState(step.lesson);
  if (!x) return true;
  const { st, p, readFinished, threshold = 0.7 } = x;
  switch (step.key) {
    case 'words': return st.learned >= st.total;
    case 'recall': return st.recall_best != null;
    case 'read': return !!readFinished;
    case 'exercise': return st.best_score != null;
    case 'test': return st.test_best != null && st.test_best >= threshold;
    default: return p?.[`${step.key}_best`] != null;
  }
}
