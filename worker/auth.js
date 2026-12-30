// Password hashing and login sessions.

const COOKIE = 'noty_session';
const SESSION_DAYS = 30;
// 100,000 is the most PBKDF2 iterations the Workers runtime allows. The count is stored
// with each hash, so it can be raised later without breaking existing passwords.
const ITERATIONS = 100_000;

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text) => Uint8Array.from(text.match(/../g), (h) => parseInt(h, 16));
const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations }, key, 256));
}

export async function hashPassword(password) {
  const salt = randomHex(16);
  return `pbkdf2$${ITERATIONS}$${salt}$${await pbkdf2(password, salt, ITERATIONS)}`;
}

// Checked when the account does not exist, so response time does not reveal which emails do.
const DUMMY = `pbkdf2$${ITERATIONS}$${'00'.repeat(16)}$${'00'.repeat(32)}`;

export async function verifyPassword(password, stored = DUMMY) {
  const [, iterations, salt, expected] = stored.split('$');
  const actual = await pbkdf2(password, salt, Number(iterations));
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

const readToken = (request) =>
  request.headers.get('Cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`))?.[1];
const cookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

/** @returns {Promise<string>} the Set-Cookie value */
export async function startSession(db, mail) {
  const token = randomHex(32);
  const now = Date.now();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    db.prepare('INSERT INTO sessions (token_hash, u_mail, expires_at) VALUES (?, ?, ?)')
      .bind(await sha256(token), mail, now + SESSION_DAYS * 86_400_000),
  ]);
  return cookie(token, SESSION_DAYS * 86_400);
}

export async function endSession(db, request) {
  const token = readToken(request);
  if (token) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return cookie('', 0);
}

/** The logged-in user's email, or null. */
export async function currentUser(db, request) {
  const token = readToken(request);
  if (!token) return null;
  return db.prepare('SELECT u_mail FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await sha256(token), Date.now()).first('u_mail');
}
