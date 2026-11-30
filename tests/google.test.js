// Đăng nhập Google: ký token giả bằng khóa riêng của test, máy chủ xác minh bằng khóa công khai tương ứng.
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { handle } from '../worker/src/handler.js';
import { createD1 } from '../worker/d1-node.js';

const NOW = 1_800_000_000_000;
const CLIENT = 'app.apps.googleusercontent.com';
let env, keys, jwk, other;
const b64 = (x) => Buffer.from(x).toString('base64url');
const alg = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const sign = async (claims = {}, { key = keys.privateKey, head = {} } = {}) => {
  const body = { iss: 'https://accounts.google.com', aud: CLIENT, sub: '111', email: 'Lan.Anh@gmail.com', email_verified: true, exp: NOW / 1000 + 3600, ...claims };
  const s = `${b64(JSON.stringify({ alg: 'RS256', kid: 'k1', ...head }))}.${b64(JSON.stringify(body))}`;
  return `${s}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(s)))}`;
};
const call = async (path, body, token) => {
  const r = await handle(new Request(`http://t${path}`, { method: body ? 'POST' : 'GET', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body ? JSON.stringify(body) : undefined }), env, { now: NOW, googleKeys: async () => [jwk] });
  return { status: r.status, ...(await r.json()) };
};
beforeAll(async () => {
  keys = await crypto.subtle.generateKey(alg, true, ['sign', 'verify']);
  other = await crypto.subtle.generateKey(alg, true, ['sign', 'verify']);
  jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'k1' };
});
beforeEach(() => {
  env = { DB: createD1(':memory:', ['0001_init', '0002_push', '0003_google'].map((f) => `worker/migrations/${f}.sql`)), ALLOWED_ORIGINS: '*', GOOGLE_CLIENT_ID: CLIENT };
});

describe('đăng nhập Google', () => {
  it('lần đầu tạo tài khoản, lần sau vào đúng tài khoản đó', async () => {
    const a = await call('/api/google', { credential: await sign() });
    expect(a.status).toBe(201);
    expect(a.user.username).toBe('lan.anh');
    const b = await call('/api/google', { credential: await sign() });
    expect(b.status).toBe(200);
    expect(b.user.id).toBe(a.user.id);
    expect((await call('/api/me', null, b.token)).user).toMatchObject({ google: true, password: false });
  });
  it('từ chối token sai chữ ký, sai ứng dụng, hết hạn, sai nơi cấp, sai thuật toán', async () => {
    for (const t of [await sign({}, { key: other.privateKey }), await sign({ aud: 'khac' }), await sign({ exp: NOW / 1000 - 600 }), await sign({ iss: 'https://evil' }), await sign({}, { head: { alg: 'none' } }), 'rac', '']) {
      expect((await call('/api/google', { credential: t })).status).toBe(401);
    }
    env.GOOGLE_CLIENT_ID = '';
    expect((await call('/api/google', { credential: await sign() })).status).toBe(503);
  });
  it('không chiếm tài khoản mật khẩu trùng tên; không đăng nhập được bằng mật khẩu rỗng', async () => {
    const p = await call('/api/register', { username: 'lan.anh', password: 'matkhau123' });
    const g = await call('/api/google', { credential: await sign() });
    expect(g.user.id).not.toBe(p.user.id);
    expect(g.user.username).toMatch(/^lan\.anh\./);
    expect((await call('/api/login', { username: g.user.username, password: '' })).status).toBe(401);
  });
  it('liên kết vào tài khoản sẵn có; Google đã gắn người khác thì báo lỗi', async () => {
    const p = await call('/api/register', { username: 'linh', password: 'matkhau123' });
    expect((await call('/api/google', { credential: await sign() }, p.token)).status).toBe(200);
    expect((await call('/api/google', { credential: await sign() })).user.username).toBe('linh');
    const q = await call('/api/register', { username: 'minh', password: 'matkhau123' });
    expect((await call('/api/google', { credential: await sign() }, q.token)).status).toBe(409);
  });
  it('xóa tài khoản Google cần xác nhận đúng tài khoản Google', async () => {
    const g = await call('/api/google', { credential: await sign() });
    expect((await call('/api/account/delete', { password: '' }, g.token)).status).toBe(401);
    expect((await call('/api/account/delete', { credential: await sign({ sub: '222' }) }, g.token)).status).toBe(401);
    expect((await call('/api/account/delete', { credential: await sign() }, g.token)).status).toBe(200);
    expect((await call('/api/me', null, g.token)).status).toBe(401);
  });
});
