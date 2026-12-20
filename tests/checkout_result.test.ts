import { describe, it, expect, vi } from 'vitest'
import { interpretOrderResponse, submitOrder } from '@/lib/checkout_result'

const respond = (status: number, body: string) => vi.fn(async () => new Response(body, { status })) as any

describe('checkout sonucu', () => {
  it('başarılı siparişte sipariş numarasını döner', async () => {
    expect(await submitOrder({ name: 'Ali', email: 'a@b.co' }, respond(200, '{"id":42,"total":120}'))).toEqual({
      kind: 'success',
      orderId: 42,
    })
  })

  it('alan hatalarını ilgili alana bağlar', async () => {
    expect(await submitOrder({ name: '', email: 'x' }, respond(400, '{"error":"Ad soyad boş olamaz","field":"name"}'))).toEqual({
      kind: 'field',
      field: 'name',
      message: 'Ad soyad boş olamaz',
    })
    expect(interpretOrderResponse(false, 400, { error: 'Geçerli bir e-posta adresi girin', field: 'email' })).toMatchObject({
      kind: 'field',
      field: 'email',
    })
  })

  it('yetersiz stokta ürün adını içeren stok hatası döner', async () => {
    expect(await submitOrder({ name: 'Ali', email: 'a@b.co' }, respond(409, '{"error":"Yetersiz stok: Termos"}'))).toEqual({
      kind: 'stock',
      message: 'Yetersiz stok: Termos',
    })
  })

  it('beklenmeyen hatada asla başarı dönmez', async () => {
    const input = { name: 'Ali', email: 'a@b.co' }
    const cases = [
      respond(500, '{"error":"Sipariş oluşturulamadı, lütfen tekrar deneyin"}'),
      respond(502, '<html>Bad gateway</html>'),
      respond(200, '{}'),
      respond(200, 'bozuk'),
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }) as any,
    ]
    for (const fetcher of cases) {
      const r = await submitOrder(input, fetcher)
      expect(r.kind).toBe('error')
      expect((r as any).message).toBeTruthy()
    }
  })
})
