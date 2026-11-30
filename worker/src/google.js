// Xác minh ID token của Google (JWT RS256) bằng khóa công khai của Google. Không cần thư viện.

const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
let cache = { keys: null, until: 0 };

async function fetchKeys(now, force = false) {
  if (!force && cache.keys && cache.until > now) return cache.keys;
  const res = await fetch(CERTS);
  if (!res.ok) throw new Error(`Không tải được khóa Google (${res.status})`);
  const age = Number((res.headers.get('Cache-Control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
  cache = { keys: (await res.json()).keys, until: now + age * 1000 };
  return cache.keys;
}

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const part = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

/** → { sub, email } hoặc null nếu token sai chữ ký, sai ứng dụng, hết hạn. getKeys: để test. */
export async function verifyGoogleToken(token, { clientId, now = Date.now(), getKeys = fetchKeys }) {
  const seg = String(token || '').split('.');
  if (seg.length !== 3) return null;
  let head, body, sig;
  try { head = part(seg[0]); body = part(seg[1]); sig = bytes(seg[2]); } catch { return null; }
  if (head.alg !== 'RS256') return null;
  const find = (keys) => keys.find((k) => k.kid === head.kid);
  // Google vừa đổi khóa: tải lại một lần.
  const jwk = find(await getKeys(now)) || find(await getKeys(now, true));
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, new TextEncoder().encode(`${seg[0]}.${seg[1]}`)))) return null;
  const allowed = String(clientId).split(',').map((s) => s.trim()).filter(Boolean);
  if (!allowed.includes(body.aud)) return null;
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(body.iss)) return null;
  const skew = 60;
  if (!(body.exp > now / 1000 - skew) || (body.nbf && body.nbf > now / 1000 + skew)) return null;
  if (!body.sub) return null;
  return { sub: String(body.sub), email: body.email_verified ? String(body.email || '').toLowerCase() : '' };
}

/** Tên hiển thị cho tài khoản Google mới: phần trước @ của email, thêm số nếu trùng. */
export async function googleUsername(g, taken) {
  const base = (g.email.split('@')[0] || '').replace(/[^a-z0-9._+-]/g, '').slice(0, 40);
  const name = base.length >= 3 ? base : `google${base}`;
  if (!(await taken(name))) return name;
  return `${name}.${crypto.randomUUID().slice(0, 6)}`;
}
