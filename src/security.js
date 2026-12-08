const crypto = require('node:crypto');
const SECRET = process.env.JWT_SECRET || 'development-only-change-me-please-32chars';
const TTL = Number(process.env.JWT_EXPIRES_IN_SECONDS || 28800);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 210000, 32, 'sha256').toString('hex');
  return `pbkdf2$210000$${salt}$${hash}`;
}
function verifyPassword(password, stored) {
  const [kind, rounds, salt, expected] = String(stored).split('$');
  if (kind !== 'pbkdf2' || !rounds || !salt || !expected) return false;
  const actual = crypto.pbkdf2Sync(password, salt, Number(rounds), 32, 'sha256').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}
function signToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: user.id, email: user.email, role: user.role, iat: now, exp: now + TTL })).toString('base64url');
  const body = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${signature}`;
}
function verifyToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const body = `${parts[0]}.${parts[1]}`;
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest();
  let actual;
  try { actual = Buffer.from(parts[2], 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (!payload.sub || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
module.exports = { hashPassword, verifyPassword, signToken, verifyToken };
