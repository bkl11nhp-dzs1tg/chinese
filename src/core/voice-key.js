// Khóa tra file tiếng đóng sẵn (public/voice/<mã>.mp3): bỏ chú thích trong ngoặc, dấu câu, khoảng trắng. Hàm thuần.

export const voiceText = (s) => String(s || '').replace(/（.*?）|\(.*?\)/g, '').replace(/[^㐀-鿿A-Za-z0-9]/g, '');

/** Mã file của một câu: FNV-1a 32 bit. male: bản giọng nam (câu hội thoại). */
export function voiceKey(text, male = false) {
  const s = voiceText(text) + (male ? '#m' : '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
