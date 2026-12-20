import { hmacSign, safeEqual } from './hmac'

export const ADMIN_SESSION_COOKIE = 'admin_session'
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 8

function sessionSecret() {
  const pw = process.env.ADMIN_PASSWORD
  return pw ? 'admin-session:' + pw : null
}

export async function createSessionToken(now = Date.now()) {
  const secret = sessionSecret()
  if (!secret) throw new Error('ADMIN_PASSWORD ortam değişkeni tanımlı değil')
  const exp = String(now + ADMIN_SESSION_MAX_AGE * 1000)
  return exp + '.' + (await hmacSign(exp, secret))
}

export async function verifySessionToken(token: string | undefined, now = Date.now()) {
  const secret = sessionSecret()
  if (!secret || !token) return false
  const [exp, sig] = token.split('.')
  if (!exp || !sig || !(Number(exp) > now)) return false
  return safeEqual(await hmacSign(exp, secret), sig)
}
