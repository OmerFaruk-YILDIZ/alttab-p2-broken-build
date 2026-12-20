import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const jar = vi.hoisted(() => new Map<string, string>())
const orderState = vi.hoisted(() => ({ orders: [] as { id: number; customerId: number }[], create: vi.fn() }))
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
import { POST as placeOrder } from '@/app/api/orders/route'
import { POST as cancel } from '@/app/api/orders/[id]/cancel/route'
import { hmacSign } from '@/lib/hmac'

vi.mock('@/lib/cart', () => ({
  getCart: async () => [{ productId: 1, quantity: 1 }],
  saveCart: vi.fn(),
  getCouponCode: async () => '',
  saveCouponCode: vi.fn(),
}))
vi.mock('@/lib/db', () => ({
  default: {
    order: {
      findMany: vi.fn(async ({ where }: { where: { customerId: number; id: { in: number[] } } }) =>
        orderState.orders.filter((o) => o.customerId === where.customerId && where.id.in.includes(o.id)),
      ),
    },
  },
}))
const cancelMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/orders', async (orig) => ({
  ...(await orig<any>()),
  cancelOrderForCustomer: cancelMock,
  createOrder: orderState.create,
}))

const cancelReq = (id: string) =>
  cancel(new Request(`http://localhost/api/orders/${id}/cancel`, { method: 'POST' }), { params: Promise.resolve({ id }) })

describe('müşteri oturum token', () => {
  beforeEach(() => vi.stubEnv('SESSION_SECRET', 'test-secret'))
  afterEach(() => vi.unstubAllEnvs())

  it('imzalı token müşteri ve izinli sipariş IDlerini döner', async () => {
    expect(await verifyCustomerToken((await createCustomerToken(42, [7, 8]))!)).toEqual({
      customerId: 42,
      orderIds: [7, 8],
    })
  })

  it('düz sayı, değiştirilmiş id veya sipariş IDsi ve bozuk imza reddedilir', async () => {
    const token = (await createCustomerToken(42, [7]))!
    expect(await verifyCustomerToken('1')).toBeNull()
    expect(await verifyCustomerToken(token.replace('v2.42.', 'v2.1.'))).toBeNull()
    expect(await verifyCustomerToken(token.replace('v2.42.7.', 'v2.42.8.'))).toBeNull()
    expect(await verifyCustomerToken(token.replace(/.$/, (c) => (c === '0' ? '1' : '0')))).toBeNull()
    expect(await verifyCustomerToken(undefined)).toBeNull()
  })

  it('eski müşteri ID tokenı, doğru eski imza olsa bile geçersizdir', async () => {
    const exp = String(Date.now() + CUSTOMER_SESSION_MAX_AGE * 1000)
    const old = `42.${exp}.${await hmacSign(exp, 'customer-session:test-secret')}`
    expect(await verifyCustomerToken(old)).toBeNull()
  })

  it('süresi dolmuş token reddedilir', async () => {
    const token = (await createCustomerToken(42, [7], Date.now() - (CUSTOMER_SESSION_MAX_AGE + 1) * 1000))!
    expect(await verifyCustomerToken(token)).toBeNull()
  })

  it('anahtar değişince eski token geçersiz olur', async () => {
    const token = (await createCustomerToken(42, [7]))!
    vi.stubEnv('SESSION_SECRET', 'yeni-secret')
    expect(await verifyCustomerToken(token)).toBeNull()
  })

  it('SESSION_SECRET yoksa token üretilmez ve doğrulanmaz', async () => {
    const token = (await createCustomerToken(42, [7]))!
    vi.stubEnv('SESSION_SECRET', '')
    expect(await createCustomerToken(42, [7])).toBeNull()
    expect(await verifyCustomerToken(token)).toBeNull()
  })
})

describe('sipariş uçlarında kimlik', () => {
  beforeEach(() => {
    vi.stubEnv('SESSION_SECRET', 'test-secret')
    jar.clear()
    cancelMock.mockReset()
    orderState.create.mockReset()
    orderState.orders = []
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
    jar.set(CUSTOMER_COOKIE, (await createCustomerToken(7, [5]))!)
    cancelMock.mockResolvedValue(null)
    expect((await cancelReq('5')).status).toBe(404)
    expect(cancelMock).toHaveBeenCalledWith(expect.anything(), 5, 7)
  })

  it('kendi siparişi iptal edilir', async () => {
    jar.set(CUSTOMER_COOKIE, (await createCustomerToken(7, [5]))!)
    cancelMock.mockResolvedValue({ id: 5, status: 'CANCELLED' })
    const res = await cancelReq('5')
    expect(res.status).toBe(200)
    expect((await res.json()).status).toBe('CANCELLED')
  })

  it('aynı müşterinin diğer siparişi geçerli ID ile bile görülemez ve iptal edilemez', async () => {
    orderState.orders = [{ id: 4, customerId: 7 }, { id: 5, customerId: 7 }]
    jar.set(CUSTOMER_COOKIE, (await createCustomerToken(7, [5]))!)
    expect(await (await listOrders()).json()).toEqual([{ id: 5, customerId: 7 }])
    expect((await cancelReq('4')).status).toBe(404)
    expect(cancelMock).not.toHaveBeenCalled()
  })

  it('başkasının e-postası ile sipariş yalnızca yeni siparişe erişim verir', async () => {
    orderState.orders = [{ id: 4, customerId: 7 }, { id: 5, customerId: 7 }]
    orderState.create.mockResolvedValue({ id: 5, customerId: 7, total: 120 })
    const res = await placeOrder(new Request('http://localhost/api/orders', {
      method: 'POST',
      body: JSON.stringify({ name: 'Farklı kişi', email: 'kurban@example.com' }),
    }))
    expect(res.status).toBe(200)
    expect(await verifyCustomerToken(jar.get(CUSTOMER_COOKIE))).toEqual({ customerId: 7, orderIds: [5] })
    expect(await (await listOrders()).json()).toEqual([{ id: 5, customerId: 7 }])
    expect((await cancelReq('4')).status).toBe(404)
  })

  it('aynı tarayıcıda sonraki sipariş önceki izinleri korur, başka müşterinin iznini taşımaz', async () => {
    jar.set(CUSTOMER_COOKIE, (await createCustomerToken(7, [5]))!)
    orderState.create.mockResolvedValueOnce({ id: 6, customerId: 7, total: 120 })
    await placeOrder(new Request('http://localhost/api/orders', {
      method: 'POST', body: '{"name":"Ali","email":"ali@example.com"}',
    }))
    expect(await verifyCustomerToken(jar.get(CUSTOMER_COOKIE))).toEqual({ customerId: 7, orderIds: [5, 6] })

    orderState.create.mockResolvedValueOnce({ id: 9, customerId: 8, total: 120 })
    await placeOrder(new Request('http://localhost/api/orders', {
      method: 'POST', body: '{"name":"Ayşe","email":"ayse@example.com"}',
    }))
    expect(await verifyCustomerToken(jar.get(CUSTOMER_COOKIE))).toEqual({ customerId: 8, orderIds: [9] })
  })
})
