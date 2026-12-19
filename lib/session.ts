export const ADMIN_SESSION_COOKIE = 'admin_session'
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 8

const encoder = new TextEncoder()

async function sign(payload: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)))
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('')
}

function sessionSecret() {
  const pw = process.env.ADMIN_PASSWORD
  return pw ? 'admin-session:' + pw : null
}

export async function createSessionToken(now = Date.now()) {
  const secret = sessionSecret()
  if (!secret) throw new Error('ADMIN_PASSWORD ortam değişkeni tanımlı değil')
  const exp = String(now + ADMIN_SESSION_MAX_AGE * 1000)
  return exp + '.' + (await sign(exp, secret))
}

export async function verifySessionToken(token: string | undefined, now = Date.now()) {
  const secret = sessionSecret()
  if (!secret || !token) return false
  const [exp, sig] = token.split('.')
  if (!exp || !sig || !(Number(exp) > now)) return false
  const expected = await sign(exp, secret)
  if (expected.length !== sig.length) return false
  let diff = 0
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i)
  return diff === 0
}
