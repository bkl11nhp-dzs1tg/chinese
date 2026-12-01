"""Tạo file tiếng đóng sẵn public/voice/*.mp3 bằng Kokoro v1.1-zh (Apache-2.0) qua sherpa-onnx, chạy offline.

    pip install sherpa-onnx lameenc numpy
    node scripts/voice-list.js voice.json
    python scripts/build-voice.py voice.json <thư mục kokoro-multi-lang-v1_1> public/voice [phần/tổng]

Chữ nhiều cách đọc (长, 了, 得…): nếu cách đọc của bộ giọng khác pinyin trong sách thì thay bằng chữ đồng âm hiếm.
"""
import json, os, re, sys, unicodedata
from collections import Counter, defaultdict
import numpy as np, lameenc, sherpa_onnx

src, model, out = sys.argv[1:4]
part, total = (int(x) for x in (sys.argv[4].split('/') if len(sys.argv) > 4 else ('0', '1')))
FEMALE, MALE = int(os.environ.get('SID_F', 3)), int(os.environ.get('SID_M', 60))
items = json.load(open(src, encoding='utf8'))
TONES = '12345'

lex = {}
for line in open(f'{model}/lexicon-zh.txt', encoding='utf8'):
    w, *ph = line.split()
    if w in lex: continue
    syl, cur = [], []
    for p in ph:
        cur.append(p)
        if p in TONES: syl.append((' '.join(cur[:-1]), p)); cur = []
    if cur or len(syl) != len(w): continue
    lex[w] = syl

def split_py(p):
    d = unicodedata.normalize('NFD', p)
    t = {'̄': '1', '́': '2', '̌': '3', '̀': '4'}
    tone = next((t[c] for c in d if c in t), '5')
    return unicodedata.normalize('NFC', ''.join(c for c in d if c not in t)).lower(), tone

# âm (không thanh) trong pinyin ↔ ký hiệu của bộ giọng: lấy theo số đông
vote = defaultdict(Counter)
for it in items:
    for ch, p in zip(it['text'], it['chars']):
        if p and ch in lex: vote[split_py(p)[0]][lex[ch][0][0]] += 1
base = {k: c.most_common(1)[0][0] for k, c in vote.items()}
homo = defaultdict(list)
for w, s in lex.items():
    if len(w) == 1: homo[s[0]].append(w)

def book_pinyin(it):
    """Pinyin in trong sách cho từ một chữ: chính xác hơn pinyin đoán theo ngữ cảnh."""
    p = (it.get('pinyin') or '').split('/')[0].strip()
    return [p] if p and len(it['text']) == 1 and ' ' not in p and '(' not in p else it['chars']

# pinyin đoán sai theo ngữ cảnh: bỏ qua / sửa tay
WRONG = {('什', 'shí'), ('参', 'shēn'), ('校', 'jiào'), ('乐', 'lè')}
FIX = {('数', 'shuò'): 'shǔ'}

D = '零一二三四五六七八九'
def number(d):
    """18 → 十八, 30 → 三十; số phòng, số điện thoại, năm: đọc từng chữ số."""
    if len(d) > 2: return ''.join(D[int(c)] for c in d)
    n = int(d)
    if n < 10: return D[n]
    return (D[n // 10] if n >= 20 else '') + '十' + (D[n % 10] if n % 10 else '')

def spoken(it):
    text, py = it['text'], book_pinyin(it)
    chars, got, i = list(text), [], 0
    while i < len(text):
        n = next((k for k in range(min(8, len(text) - i), 0, -1) if text[i:i + k] in lex), 0)
        if not n: got.append(None); i += 1; continue
        got += lex[text[i:i + n]]; i += n
    swaps = []
    for k, (g, p) in enumerate(zip(got, py)):
        if not g or not p or p == 'r' or (text[k], p) in WRONG or (text[k] == '只' and k and text[k - 1] == '不'): continue
        p = FIX.get((text[k], p), p)
        b, t = split_py(p)
        want = (base.get(b, g[0]), t)
        soft = want[1] == '5' or g[1] == '5' or {want[1], g[1]} == {'2', '3'} or text[k] in '一不'
        if g[0] == want[0] and (g[1] == want[1] or (soft and len(text) > 1)): continue
        c = [x for x in homo.get(want, []) if x not in text]
        if c: chars[k] = max(c); swaps.append((text[k], p, chars[k]))
    # giữ dấu câu của câu gốc
    it_, res = iter(chars), []
    for ch in it['say']:
        if ch in '，。？！、；：,.?!': res.append(ch)
        elif ch.isalnum(): res.append(next(it_, ''))
    s = re.sub(r'\d+', lambda m: number(m.group()), ''.join(res))
    return (s if s and s[-1] in '。？！' else s + '。'), swaps

if '--check' in sys.argv:
    n = 0
    for it in items:
        s, sw = spoken(it)
        if sw: n += 1; print(it['text'], sw)
    print(n, 'mục có thay chữ'); sys.exit()

cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=f'{model}/model.onnx', voices=f'{model}/voices.bin', tokens=f'{model}/tokens.txt',
        data_dir=f'{model}/espeak-ng-data', dict_dir='', lexicon=f'{model}/lexicon-us-en.txt,{model}/lexicon-zh.txt'), num_threads=4))
tts = sherpa_onnx.OfflineTts(cfg)
os.makedirs(out, exist_ok=True)
todo = [x for k, x in enumerate(items) if k % total == part]
for n, it in enumerate(todo):
    f = f"{out}/{it['key']}.mp3"
    if os.path.exists(f): continue
    text = spoken(it)[0]
    sid = MALE if it['male'] else FEMALE
    # Tốc độ 1.0: đọc chậm hơn (speed < 1) bộ giọng thêm âm thừa ở đầu từ ngắn. App tự phát chậm khi cần.
    a = tts.generate(text, sid=sid, speed=1.0)
    x, sr = np.array(a.samples, dtype=np.float32), a.sample_rate
    if not len(x): print('rỗng', it['text']); continue
    loud = np.where(np.abs(x) > 0.02 * np.abs(x).max())[0]
    x = x[max(0, loud[0] - int(sr * .05)):loud[-1] + int(sr * .14)]
    k = min(len(x), int(sr * .012)); x[:k] *= np.linspace(0, 1, k)
    x = x / (np.abs(x).max() or 1) * 0.92
    enc = lameenc.Encoder(); enc.set_bit_rate(40); enc.set_in_sample_rate(sr); enc.set_channels(1); enc.set_quality(2); enc.silence()
    data = enc.encode((x * 32767).astype(np.int16).tobytes()) + enc.flush()
    open(f, 'wb').write(data)
    if n % 50 == 0: print(part, n, len(todo), flush=True)
