const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const encoder = new TextEncoder();

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

export const sha256Hex = async (text: string) => {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return toHex(new Uint8Array(digest));
};

const timingSafeEqualHex = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

export const verifyPassword = async (input: string, expected: string) => {
  const [inputHash, expectedHash] = await Promise.all([sha256Hex(input), sha256Hex(expected)]);
  return timingSafeEqualHex(inputHash, expectedHash);
};

export const createSession = async (db: D1Database) => {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const token = toHex(randomBytes);
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + SESSION_TTL_SECONDS;

  await db.batch([
    db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').bind(now),
    db
      .prepare('INSERT INTO admin_sessions (token_hash, expires_at, created_at) VALUES (?, ?, ?)')
      .bind(tokenHash, expiresAt, now),
  ]);

  return { token, expiresAt: expiresAt * 1000 };
};

export const verifySessionToken = async (db: D1Database, token: string) => {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare('SELECT token_hash FROM admin_sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(tokenHash, Math.floor(Date.now() / 1000))
    .first<{ token_hash: string }>();
  return Boolean(row);
};

export const deleteSessionToken = async (db: D1Database, token: string) => {
  if (!/^[a-f0-9]{64}$/.test(token)) return;
  const tokenHash = await sha256Hex(token);
  await db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(tokenHash).run();
};

export const extractBearerToken = (authorization: string | null) => {
  if (!authorization) return '';
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match ? match[1].trim() : '';
};

// 基于内存的登录失败限流（按 IP 在 60 秒窗口内最多失败 10 次），降低口令暴力破解风险。
const loginAttempts = new Map<string, number[]>();

const activeFailures = (ip: string, now: number) => {
  const windowMs = 60_000;
  return (loginAttempts.get(ip) || []).filter((time) => now - time < windowMs);
};

export const isLoginRateLimited = (ip: string, now = Date.now()) =>
  activeFailures(ip, now).length >= 10;

export const recordFailedLogin = (ip: string, now = Date.now()) => {
  const recent = activeFailures(ip, now);
  recent.push(now);
  loginAttempts.set(ip, recent);
  if (loginAttempts.size > 5000) {
    for (const key of loginAttempts.keys()) {
      if (activeFailures(key, now).length === 0) loginAttempts.delete(key);
    }
  }
};

export const resetLoginRateLimit = (ip: string) => {
  loginAttempts.delete(ip);
};
