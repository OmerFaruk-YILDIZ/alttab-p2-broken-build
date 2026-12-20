import { cookies } from 'next/headers'
import { CUSTOMER_COOKIE } from './config'
import { hmacSign, safeEqual } from './hmac'

export const CUSTOMER_SESSION_MAX_AGE = 60 * 60 * 24 * 30

function customerSecret() {
  const secret = process.env.SESSION_SECRET
  return secret ? 'customer-session:' + secret : null
}

export async function createCustomerToken(customerId: number, now = Date.now()) {
  const secret = customerSecret()
  if (!secret) return null
  const payload = `${customerId}.${now + CUSTOMER_SESSION_MAX_AGE * 1000}`
  return payload + '.' + (await hmacSign(payload, secret))
}

export async function verifyCustomerToken(token: string | undefined, now = Date.now()) {
  const secret = customerSecret()
  if (!secret || !token) return null
  const [id, exp, sig] = token.split('.')
  const customerId = Number(id)
  if (!Number.isInteger(customerId) || customerId <= 0 || !(Number(exp) > now) || !sig) return null
  return safeEqual(await hmacSign(`${id}.${exp}`, secret), sig) ? customerId : null
}

export async function getCustomerId() {
  const store = await cookies()
  return verifyCustomerToken(store.get(CUSTOMER_COOKIE)?.value)
}

export async function setCustomerSession(customerId: number) {
  const token = await createCustomerToken(customerId)
  if (!token) {
    console.error('SESSION_SECRET ortam değişkeni tanımlı değil; müşteri oturumu açılamadı.')
    return
  }
  const store = await cookies()
  store.set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: CUSTOMER_SESSION_MAX_AGE,
  })
}
