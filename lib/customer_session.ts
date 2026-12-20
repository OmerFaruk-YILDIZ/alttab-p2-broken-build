import { cookies } from 'next/headers'
import { CUSTOMER_COOKIE } from './config'
import { hmacSign, safeEqual } from './hmac'

export const CUSTOMER_SESSION_MAX_AGE = 60 * 60 * 24 * 30
const MAX_ORDERS = 50

export type CustomerSession = { customerId: number; orderIds: number[] }

function customerSecret() {
  const secret = process.env.SESSION_SECRET
  return secret ? 'customer-orders:v2:' + secret : null
}

function validId(id: number) {
  return Number.isSafeInteger(id) && id > 0
}

export async function createCustomerToken(customerId: number, orderIds: number[], now = Date.now()) {
  const secret = customerSecret()
  if (
    !secret ||
    !validId(customerId) ||
    !orderIds.length ||
    orderIds.length > MAX_ORDERS ||
    orderIds.some((id) => !validId(id))
  ) return null
  const payload = `v2.${customerId}.${orderIds.join(',')}.${now + CUSTOMER_SESSION_MAX_AGE * 1000}`
  return payload + '.' + (await hmacSign(payload, secret))
}

export async function verifyCustomerToken(token: string | undefined, now = Date.now()) {
  const secret = customerSecret()
  if (!secret || !token) return null
  const parts = token.split('.')
  if (parts.length !== 5 || parts[0] !== 'v2') return null
  const [, id, ids, exp, sig] = parts
  const customerId = Number(id)
  const orderIds = ids.split(',').map(Number)
  if (
    !validId(customerId) ||
    !/^[1-9]\d*$/.test(id) ||
    !orderIds.length ||
    orderIds.length > MAX_ORDERS ||
    !/^[1-9]\d*(,[1-9]\d*)*$/.test(ids) ||
    orderIds.some((orderId) => !validId(orderId)) ||
    !Number.isSafeInteger(Number(exp)) ||
    !(Number(exp) > now) ||
    !sig
  ) return null
  const payload = `v2.${id}.${ids}.${exp}`
  return safeEqual(await hmacSign(payload, secret), sig) ? { customerId, orderIds } : null
}

export async function getCustomerSession() {
  const store = await cookies()
  return verifyCustomerToken(store.get(CUSTOMER_COOKIE)?.value)
}

export async function setCustomerSession(customerId: number, orderId: number) {
  const existing = await getCustomerSession()
  const previous = existing?.customerId === customerId ? existing.orderIds : []
  const ids = [...previous.filter((id) => id !== orderId), orderId].slice(-MAX_ORDERS)
  const token = await createCustomerToken(customerId, ids)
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
