// Ghi danh sách mã file tiếng có trong public/voice/ vào src/core/voice-index.json (chạy sau build-voice.py).
import { readdirSync, writeFileSync } from 'node:fs';
const keys = readdirSync(new URL('../public/voice/', import.meta.url)).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort();
writeFileSync(new URL('../src/core/voice-index.json', import.meta.url), JSON.stringify(keys.join(' ')));
console.log(`${keys.length} file tiếng`);
