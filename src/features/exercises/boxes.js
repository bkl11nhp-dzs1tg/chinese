// Luyện dịch: viết câu tiếng Trung bằng tay, mỗi chữ một ô (như vở luyện dịch). Bấm ô để viết ở bảng lớn bên dưới.

import { h } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { gradeSentence } from '../../core/practice.js';
import { charPad, PASS_INK } from './handwriting.js';

const HAN = /[㐀-鿿]/;
const MINI = 96;

/** Trả về { el, result(), showAnswer(r) }. onChange(ready). */
export function boxArea(answer, { onChange } = {}) {
  const chars = [...answer];
  const size = Math.min(250, Math.floor((globalThis.innerWidth || 390) - 130));
  const cells = [];
  let cur = 0;
  let typing = false;
  const slot = h('div', { class: 'bx-slot' });
  const row = h('div', { class: 'bx-row' });
  for (const ch of chars) {
    if (!HAN.test(ch)) { row.append(h('span', { class: 'bx-punct han' }, ch)); continue; }
    const k = cells.length;
    const mini = h('canvas', { class: 'bx-mini', width: MINI, height: MINI });
    const key = h('span', { class: 'bx-key han', lang: 'zh-CN' });
    const btn = h('button', { class: 'bx-cell', type: 'button', 'aria-label': `Ô ${k + 1}`, onclick: () => open(k) }, mini, key);
    const cell = { ch, btn, mini, key, hinted: false };
    cell.pad = charPad(ch, { size, onInk: () => { copy(cell); ready(); } });
    cells.push(cell);
    row.append(btn);
  }
  const input = h('textarea', { class: 'compose-input han bx-input', lang: 'zh-CN', rows: 2, autocomplete: 'off', spellcheck: false, 'aria-label': 'Câu tiếng Trung' });
  const ready = () => onChange?.(typing ? input.value.trim() !== '' : cells.some((c) => !c.pad.isEmpty()));
  input.addEventListener('input', ready);

  function copy(c) {
    const g = c.mini.getContext('2d');
    g.clearRect(0, 0, MINI, MINI);
    if (!c.pad.isEmpty()) g.drawImage(c.pad.el.querySelector('canvas'), 0, 0, MINI, MINI);
    c.btn.classList.toggle('filled', !c.pad.isEmpty());
  }
  function open(k) {
    cells[cur].pad.setGuide(false);
    cur = Math.max(0, Math.min(cells.length - 1, k));
    cells.forEach((c, i) => c.btn.classList.toggle('on', i === cur));
    slot.replaceChildren(cells[cur].pad.el);
    hintBtn.classList.remove('selected');
    prevBtn.disabled = cur === 0;
    nextBtn.disabled = cur === cells.length - 1;
  }
  const prevBtn = h('button', { class: 'btn tinted icon-only bx-nav', type: 'button', 'aria-label': 'Ô trước', onclick: () => open(cur - 1) }, icon('back'));
  const nextBtn = h('button', { class: 'btn tinted icon-only bx-nav', type: 'button', 'aria-label': 'Ô sau', onclick: () => open(cur + 1) }, icon('chevron'));
  const hintBtn = h('button', { class: 'chip opt', type: 'button', onclick: () => {
    const on = !hintBtn.classList.contains('selected');
    hintBtn.classList.toggle('selected', on);
    cells[cur].pad.setGuide(on);
    if (on) { cells[cur].hinted = true; cells[cur].btn.classList.add('hinted'); }
  } }, icon('eye'), 'Gợi ý');
  const undoBtn = h('button', { class: 'chip opt', type: 'button', 'aria-label': 'Hoàn tác', title: 'Hoàn tác', onclick: () => cells[cur].pad.undo() }, icon('undo'));
  const clearBtn = h('button', { class: 'chip opt', type: 'button', 'aria-label': 'Xóa', title: 'Xóa', onclick: () => cells[cur].pad.clear() }, icon('trash'));
  const kbBtn = h('button', { class: 'chip opt', type: 'button', 'aria-label': 'Gõ bàn phím', title: 'Gõ bàn phím', 'aria-pressed': 'false', onclick: () => {
    typing = !typing;
    el.classList.toggle('typing', typing);
    kbBtn.classList.toggle('selected', typing);
    kbBtn.setAttribute('aria-pressed', String(typing));
    if (typing) input.focus();
    ready();
  } }, icon('keyboard'));
  const diff = h('div', { class: 'compose-diff hidden' });
  const board = h('div', { class: 'bx-board' }, prevBtn, slot, nextBtn);
  const tools = h('div', { class: 'hw-tools bx-tools' }, hintBtn, undoBtn, clearBtn, kbBtn);
  const el = h('div', { class: 'bx-area' }, row, board, input, diff, tools);
  open(0);

  return {
    el,
    result() {
      if (typing) {
        const r = gradeSentence(input.value, answer);
        return { ...r, text: input.value, passed: r.diff.filter((d) => d.kind === 'ok').length, total: cells.length };
      }
      const reads = cells.map((c) => ({ target: c.ch, ...(c.pad.read() || { ch: null, ok: null }) }));
      const marks = cells.map((c, i) => !c.pad.isEmpty() && !c.hinted && reads[i].ok !== false && c.pad.score() >= PASS_INK);
      const passed = marks.filter(Boolean).length;
      return { marks, reads: reads.filter((_, i) => !cells[i].pad.isEmpty()), passed, total: cells.length, score: passed / cells.length, ok: passed / cells.length >= 0.8, hints: cells.filter((c) => c.hinted).length };
    },
    showAnswer(r) {
      board.remove();
      tools.remove();
      if (typing) {
        diff.replaceChildren(...r.diff.map((d) => h('span', { class: ['cd', d.kind], lang: 'zh-CN' }, d.ch)));
        diff.classList.remove('hidden');
        return;
      }
      input.remove();
      cells.forEach((c, i) => { c.btn.classList.remove('on'); c.btn.classList.add(r.marks[i] ? 'ok' : 'no'); c.key.textContent = c.ch; });
    },
  };
}
