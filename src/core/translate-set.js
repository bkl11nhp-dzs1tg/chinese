// Câu cho "Luyện dịch" (Việt → Trung, viết vào ô): ví dụ ngữ pháp, bài khóa và câu sách bài tập của các bài trong phạm vi. Hàm thuần.

const SENT_RX = /^[㐀-鿿，。？！、：“”]+$/;
const bare = (s) => String(s || '').replace(/[^㐀-鿿]/g, '');
const cleanVi = (s) => String(s || '').replace(/^\([^)]*\)\s*/, '').trim();

/** Điểm ngữ pháp có cụm chữ Hán (trong tên) xuất hiện trong câu. Ưu tiên cụm dài nhất. */
export function grammarFor(zh, points = []) {
  let best = null, len = 0;
  for (const g of points) {
    for (const r of String(g.title || '').match(/[㐀-鿿]+/g) || []) if (r.length > len && zh.includes(r)) { best = g; len = r.length; }
  }
  return best;
}

const slim = (g) => (g ? { title: g.title, note: g.note || '' } : null);

/** → [{ zh, vi, grammar:{title,note}|null, lesson }] không trùng, 3–14 chữ. */
export function translateSentences(lessons, exercisesByLesson = new Map()) {
  const out = [];
  const seen = new Set();
  const add = (zh, vi, grammar, lesson) => {
    const text = String(zh || '').replace(/\s/g, '');
    const key = bare(text);
    const v = cleanVi(vi);
    if (!v || key.length < 3 || key.length > 14 || !SENT_RX.test(text) || seen.has(key)) return;
    seen.add(key);
    out.push({ zh: text, vi: v, grammar: slim(grammar), lesson });
  };
  for (const l of lessons) {
    const gp = l.grammar_points || [];
    for (const g of gp) for (const e of g.examples || []) add(e.zh, e.vi, g, l.id);
    for (const t of l.texts || []) for (const ln of t.lines || []) add(ln.zh, ln.vi, grammarFor(ln.zh || '', gp), l.id);
    for (const e of exercisesByLesson.get(l.id) || []) {
      if (e.type !== 'reorder' || !Array.isArray(e.answer)) continue;
      const vi = String(e.prompt || '').match(/“(.+)”/)?.[1];
      const zh = e.answer.join('');
      if (vi) add(zh, vi, grammarFor(zh, gp), l.id);
    }
  }
  return out;
}
