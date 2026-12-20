import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { createTestDb, seedProducts } from './helpers/testDb'
import { findValidCoupon } from '@/lib/coupons'
import { summarizeCart } from '@/lib/cart'
import { createOrder, OrderError } from '@/lib/orders'
import { calculateBreakdown } from '@/lib/pricing'

const db = createTestDb('coupons')
const NOW = new Date('2026-12-20T12:00:00Z')
let products: Awaited<ReturnType<typeof seedProducts>>

async function couponError(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e) => e.message,
  )
}

describe('kuponlar', () => {
  beforeAll(() => db.$connect())
  afterAll(() => db.$disconnect())
  beforeEach(async () => {
    products = await seedProducts(db, [
      { name: 'Klavye', price: 1500, stock: 10 },
      { name: 'Defter', price: 100, stock: 10 },
    ])
    await db.coupon.deleteMany()
    await db.coupon.createMany({
      data: [
        { code: 'HOSGELDIN10', percent: 10, active: true },
        { code: 'YILBASI25', percent: 25, active: true, minTotal: 500, expiresAt: new Date('2099-01-15') },
        { code: 'ESKI2023', percent: 30, active: false },
        { code: 'BAYRAM20', percent: 20, active: true, expiresAt: new Date('2026-04-01') },
      ],
    })
  })

  it('geçerli kupon, büyük/küçük harf duyarsız', async () => {
    expect((await findValidCoupon(db, 'hosgeldin10', 100, NOW)).percent).toBe(10)
    expect((await findValidCoupon(db, '  YilBasi25 ', 500, NOW)).percent).toBe(25)
  })

  it('pasif ve olmayan kod: "Kupon kodu geçersiz."', async () => {
    expect(await couponError(findValidCoupon(db, 'ESKI2023', 1000, NOW))).toBe('Kupon kodu geçersiz.')
    expect(await couponError(findValidCoupon(db, 'YOKBOYLE', 1000, NOW))).toBe('Kupon kodu geçersiz.')
    expect(await couponError(findValidCoupon(db, '', 1000, NOW))).toBe('Kupon kodu geçersiz.')
  })

  it('süresi dolmuş: "Bu kuponun süresi dolmuş."', async () => {
    expect(await couponError(findValidCoupon(db, 'BAYRAM20', 1000, NOW))).toBe('Bu kuponun süresi dolmuş.')
    expect(await couponError(findValidCoupon(db, 'YILBASI25', 1000, new Date('2099-02-01')))).toBe(
      'Bu kuponun süresi dolmuş.',
    )
  })

  it('alt limit altında: "Bu kupon 500,00 ₺ ve üzeri siparişlerde geçerli."', async () => {
    expect(await couponError(findValidCoupon(db, 'YILBASI25', 499.99, NOW))).toBe(
      'Bu kupon 500,00 ₺ ve üzeri siparişlerde geçerli.',
    )
  })

  it('kupon hacim indiriminden sonra, KDV indirimlerden sonra uygulanır', () => {
    expect(calculateBreakdown([{ price: 2000, quantity: 1 }], 10)).toEqual({
      subtotal: 2000,
      volumeDiscount: 200,
      couponDiscount: 180,
      discount: 380,
      tax: 324,
      total: 1944,
    })
  })

  it('kuponlu sipariş sepette görünen tutarla oluşur, kupon kodu ve indirimi kaydedilir', async () => {
    const cart = [
      { productId: products[0].id, quantity: 1 },
      { productId: products[1].id, quantity: 2 },
    ]
    const summary = await summarizeCart(db, cart, 'yilbasi25')
    expect(summary.couponError).toBeNull()
    expect(summary.totals).toMatchObject({ subtotal: 1700, volumeDiscount: 170, couponDiscount: 382.5, total: 1377 })

    const order = await createOrder(db, { name: 'Ali', email: 'ali@example.com', cart, couponCode: 'yilbasi25' })
    expect(order).toMatchObject({
      subtotal: summary.totals.subtotal,
      discount: summary.totals.discount,
      tax: summary.totals.tax,
      total: summary.totals.total,
      couponCode: 'YILBASI25',
      couponDiscount: 382.5,
    })
  })

  it('geçersiz kuponla sipariş oluşmaz, stok değişmez', async () => {
    const cart = [{ productId: products[1].id, quantity: 1 }]
    const err = await createOrder(db, { name: 'Ali', email: 'ali@example.com', cart, couponCode: 'YILBASI25' }).catch(
      (e) => e,
    )
    expect(err).toBeInstanceOf(OrderError)
    expect(err.status).toBe(400)
    expect(err.message).toBe('Bu kupon 500,00 ₺ ve üzeri siparişlerde geçerli.')
    expect(await db.order.count()).toBe(0)
    expect((await db.product.findUnique({ where: { id: products[1].id } }))?.stock).toBe(10)
  })

  it('sepette geçersiz kupon toplamı değiştirmez ve hata mesajı döner', async () => {
    const summary = await summarizeCart(db, [{ productId: products[1].id, quantity: 1 }], 'ESKI2023')
    expect(summary.coupon).toBeNull()
    expect(summary.couponError).toBe('Kupon kodu geçersiz.')
    expect(summary.totals.total).toBe(120)
  })
})
