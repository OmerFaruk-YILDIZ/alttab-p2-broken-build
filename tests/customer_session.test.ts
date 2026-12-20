import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const jar = vi.hoisted(() => new Map<string, string>())
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}))

import {
  createCustomerToken,
  verifyCustomerToken,
  CUSTOMER_SESSION_MAX_AGE,
} from '@/lib/customer_session'
import { CUSTOMER_COOKIE } from '@/lib/config'
import { GET as listOrders } from '@/app/api/orders/route'
import { POST as cancel } from '@/app/api/orders/[id]/cancel/route'

vi.mock('@/lib/db', () => ({ default: { order: { findMany: vi.fn(async () => []) } } }))
const cancelMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/orders', async (orig) => ({ ...(await orig<any>()), cancelOrderForCustomer: cancelMock }))

const cancelReq = (id: string) =>
  cancel(new Request(`http://localhost/api/orders/${id}/cancel`, { method: 'POST' }), { params: Promise.resolve({ id }) })

describe('müşteri oturum token', () => {
  beforeEach(() => vi.stubEnv('SESSION_SECRET', 'test-secret'))
  afterEach(() => vi.unstubAllEnvs())

  it('imzalı token müşteri id döner', async () => {
    expect(await verifyCustomerToken((await createCustomerToken(42))!)).toBe(42)
  })

  it('düz sayı, değiştirilmiş id veya bozuk imza reddedilir', async () => {
    const token = (await createCustomerToken(42))!
    const [, exp, sig] = token.split('.')
    expect(await verifyCustomerToken('1')).toBeNull()
    expect(await verifyCustomerToken(`1.${exp}.${sig}`)).toBeNull()
    expect(await verifyCustomerToken(`42.${exp}.${sig.replace(/.$/, (c) => (c === '0' ? '1' : '0'))}`)).toBeNull()
    expect(await verifyCustomerToken(undefined)).toBeNull()
  })

  it('süresi dolmuş token reddedilir', async () => {
    const token = (await createCustomerToken(42, Date.now() - (CUSTOMER_SESSION_MAX_AGE + 1) * 1000))!
    expect(await verifyCustomerToken(token)).toBeNull()
  })

  it('anahtar değişince eski token geçersiz olur', async () => {
    const token = (await createCustomerToken(42))!
    vi.stubEnv('SESSION_SECRET', 'yeni-secret')
    expect(await verifyCustomerToken(token)).toBeNull()
  })

  it('SESSION_SECRET yoksa token üretilmez ve doğrulanmaz', async () => {
    const token = (await createCustomerToken(42))!
    vi.stubEnv('SESSION_SECRET', '')
    expect(await createCustomerToken(42)).toBeNull()
    expect(await verifyCustomerToken(token)).toBeNull()
  })
})

describe('sipariş uçlarında kimlik', () => {
  beforeEach(() => {
    vi.stubEnv('SESSION_SECRET', 'test-secret')
    jar.clear()
    cancelMock.mockReset()
  })
  afterEach(() => vi.unstubAllEnvs())

  it('cookie yoksa GET /api/orders 401 döner', async () => {
    expect((await listOrders()).status).toBe(401)
  })

  it('sahte cookie ile GET /api/orders 401 döner', async () => {
    jar.set(CUSTOMER_COOKIE, '1')
    expect((await listOrders()).status).toBe(401)
  })

  it('cookie yoksa iptal 401 döner ve iptal çalışmaz', async () => {
    expect((await cancelReq('5')).status).toBe(401)
    expect(cancelMock).not.toHaveBeenCalled()
  })

  it('başkasının veya olmayan sipariş 404 döner', async () => {
    jar.set(CUSTOMER_COOKIE, (await createCustomerToken(7))!)
    cancelMock.mockResolvedValue(null)
    expect((await cancelReq('5')).status).toBe(404)
    expect(cancelMock).toHaveBeenCalledWith(expect.anything(), 5, 7)
  })

  it('kendi siparişi iptal edilir', async () => {
    jar.set(CUSTOMER_COOKIE, (await createCustomerToken(7))!)
    cancelMock.mockResolvedValue({ id: 5, status: 'CANCELLED' })
    const res = await cancelReq('5')
    expect(res.status).toBe(200)
    expect((await res.json()).status).toBe('CANCELLED')
  })
})
