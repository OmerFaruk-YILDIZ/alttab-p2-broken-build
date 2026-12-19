import { describe, it, expect } from 'vitest'
import { calculateTotal } from '@/lib/pricing'
import { calculateOrderTotal } from '@/utils/order_utils'
import { calcCartTotal } from '@/helpers/cartHelpers'

describe('calculateTotal', () => {
  it('KDV %20 olarak indirimsiz tutara eklenir', () => {
    expect(calculateTotal([{ price: 100, quantity: 1 }])).toEqual({ subtotal: 100, discount: 0, tax: 20, total: 120 })
  })

  it('tam 1000 TL de hacim indirimi uygulanmaz', () => {
    expect(calculateTotal([{ price: 1000, quantity: 1 }])).toEqual({ subtotal: 1000, discount: 0, tax: 200, total: 1200 })
  })

  it('1000 TL yi geçince %10 indirim uygulanır, KDV indirimli tutardan hesaplanır', () => {
    expect(calculateTotal([{ price: 1000.01, quantity: 1 }])).toEqual({
      subtotal: 1000.01,
      discount: 100,
      tax: 180,
      total: 1080.01,
    })
  })

  it('kupon hacim indirimi sonrası tutara uygulanır', () => {
    const t = calculateTotal([{ price: 2000, quantity: 1 }], 10)
    expect(t.discount).toBe(380)
    expect(t.tax).toBe(324)
    expect(t.total).toBe(1944)
  })

  it('sepet ve sipariş aynı sepet için birebir aynı tutarı verir', () => {
    const cart = [
      { productId: 1, quantity: 3, product: { price: 333.33 } },
      { productId: 2, quantity: 2, product: { price: 216.67 } },
    ]
    const order = calculateOrderTotal(cart.map((c) => ({ price: c.product.price, quantity: c.quantity })))
    expect(calcCartTotal(cart)).toEqual(order)
  })
})
