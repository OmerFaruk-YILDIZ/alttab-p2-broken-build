import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = vi.hoisted(() => ({ cart: [] as any[], createOrder: vi.fn() }))

vi.mock('next/headers', () => ({ cookies: async () => ({ set: vi.fn(), get: vi.fn() }) }))
vi.mock('@/lib/db', () => ({ default: {} }))
vi.mock('@/lib/cart', () => ({
  getCart: async () => state.cart,
  saveCart: vi.fn(),
  getCouponCode: async () => '',
  saveCouponCode: vi.fn(),
}))
vi.mock('@/lib/orders', async (orig) => ({ ...(await orig<any>()), createOrder: state.createOrder }))

import { POST } from '@/app/api/orders/route'
import { OrderError } from '@/lib/orders'

const post = (body: any) => POST(new Request('http://localhost/api/orders', { method: 'POST', body: JSON.stringify(body) }))

describe('POST /api/orders', () => {
  beforeEach(() => {
    state.createOrder.mockReset()
  })

  it('başarılı yanıt biçimi { id, total }', async () => {
    state.createOrder.mockResolvedValue({ id: 7, total: 120, customerId: 1 })
    const res = await post({ name: 'Ali', email: 'ali@example.com' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 7, total: 120 })
  })

  it('OrderError durum kodunu ve mesajını döner', async () => {
    state.createOrder.mockImplementation(async () => {
      throw new OrderError(409, 'Yetersiz stok: Termos')
    })
    const res = await post({})
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'Yetersiz stok: Termos' })
  })

  it('beklenmeyen hata 500 döner ve ayrıntı sızdırmaz', async () => {
    state.createOrder.mockImplementation(async () => {
      throw new Error('SQLITE_BUSY: gizli detay')
    })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await post({})
    const body = await res.json()
    expect(res.status).toBe(500)
    expect(body.error).toBeTruthy()
    expect(JSON.stringify(body)).not.toMatch(/SQLITE|gizli/)
    expect(spy).toHaveBeenCalled()
  })

  it('bozuk JSON gövdesinde 2xx dönmez', async () => {
    state.createOrder.mockImplementation(async () => {
      throw new OrderError(400, 'Ad soyad boş olamaz', 'name')
    })
    const res = await POST(new Request('http://localhost/api/orders', { method: 'POST', body: '{bozuk' }))
    expect(res.status).toBe(400)
  })
})
