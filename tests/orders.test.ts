import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { createTestDb, seedProducts } from './helpers/testDb'
import { createOrder, OrderError } from '@/lib/orders'

const db = createTestDb('orders')
let products: Awaited<ReturnType<typeof seedProducts>>

async function expectOrderError(p: Promise<unknown>, status: number, message: RegExp) {
  const err = await p.then(
    () => null,
    (e) => e,
  )
  expect(err).toBeInstanceOf(OrderError)
  expect(err.status).toBe(status)
  expect(err.message).toMatch(message)
}

async function snapshot() {
  return {
    orders: await db.order.count(),
    stock: (await db.product.findMany({ orderBy: { id: 'asc' } })).map((p) => p.stock),
  }
}

describe('createOrder', () => {
  beforeAll(() => db.$connect())
  afterAll(() => db.$disconnect())
  beforeEach(async () => {
    products = await seedProducts(db, [
      { name: 'Kahve', price: 100, stock: 5 },
      { name: 'Termos', price: 50, stock: 1 },
    ])
  })

  it('başarılı siparişte sipariş oluşur ve stok düşer', async () => {
    const order = await createOrder(db, {
      name: 'Ali Veli',
      email: 'Ali@Example.com',
      cart: [{ productId: products[0].id, quantity: 2 }],
    })
    expect(order.total).toBe(240)
    expect((await db.customer.findUnique({ where: { id: order.customerId } }))?.email).toBe('ali@example.com')
    expect((await snapshot()).stock).toEqual([3, 1])
  })

  it('yetersiz stokta 409 döner, ürün adını söyler, hiçbir şey değişmez', async () => {
    const before = await snapshot()
    await expectOrderError(
      createOrder(db, { name: 'Ali', email: 'ali@example.com', cart: [{ productId: products[1].id, quantity: 2 }] }),
      409,
      /Termos/,
    )
    expect(await snapshot()).toEqual(before)
    expect(await db.customer.count()).toBe(0)
  })

  it('geçersiz e-posta ve boş ad 400 döner', async () => {
    const cart = [{ productId: products[0].id, quantity: 1 }]
    await expectOrderError(createOrder(db, { name: 'Ali', email: 'gecersiz', cart }), 400, /e-posta/)
    await expectOrderError(createOrder(db, { name: 'Ali', cart }), 400, /e-posta/)
    await expectOrderError(createOrder(db, { name: '  ', email: 'ali@example.com', cart }), 400, /Ad soyad/)
    expect(await db.order.count()).toBe(0)
  })

  it('veritabanında olmayan ürün 400 döner, sunucu çökmez', async () => {
    const before = await snapshot()
    await expectOrderError(
      createOrder(db, { name: 'Ali', email: 'ali@example.com', cart: [{ productId: 99999, quantity: 1 }] }),
      400,
      /artık satışta değil/,
    )
    expect(await snapshot()).toEqual(before)
  })
})
