// Nạp bộ nhận dạng chữ viết tay một lần (dữ liệu nét đóng sẵn trong app, dùng được khi offline).

import { createRecognizer } from '../../core/ink.js';

let rec = null;
let loading = null;

export function loadRecognizer() {
  return (loading ||= import('./ink-data.json').then((m) => (rec = createRecognizer(m.default))).catch(() => { loading = null; return null; }));
}

/** Kiểm tra chữ vừa viết (đồng bộ). null khi bộ nhận dạng chưa nạp xong hoặc không có chữ này. */
export const checkInk = (strokes, target) => (rec ? rec.check(strokes, target) : null);
