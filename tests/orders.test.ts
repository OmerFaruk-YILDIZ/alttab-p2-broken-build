import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest'
import { createTestDb, seedProducts } from './helpers/testDb'
import { cancelOrderForCustomer, createOrder, OrderError } from '@/lib/orders'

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
  afterEach(() => {
    vi.restoreAllMocks()
  })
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

  it('stok 1 iken iki eşzamanlı siparişten yalnızca biri başarılı olur', async () => {
    const order = (email: string) =>
      createOrder(db, { name: 'Ali', email, cart: [{ productId: products[1].id, quantity: 1 }] })
    const results = await Promise.allSettled([order('a@example.com'), order('b@example.com')])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toBeInstanceOf(OrderError)
    expect(rejected.reason.status).toBe(409)
    expect((await snapshot()).stock).toEqual([5, 0])
    expect(await db.order.count()).toBe(1)
  })

  it('stok veritabanındaki güncel değerden düşülür', async () => {
    const cart = [{ productId: products[0].id, quantity: 2 }]
    await Promise.all([
      createOrder(db, { name: 'Ali', email: 'a@example.com', cart }),
      createOrder(db, { name: 'Ayşe', email: 'b@example.com', cart }),
    ])
    expect((await snapshot()).stock).toEqual([1, 1])
  })

  it('sipariş kaydı yarıda hata verirse stok düşümü geri alınır', async () => {
    const realTransaction = db.$transaction.bind(db) as any
    vi.spyOn(db, '$transaction').mockImplementation(((fn: any) =>
      realTransaction((tx: any) =>
        fn(
          new Proxy(tx, {
            get: (t, k) =>
              k === 'order'
                ? {
                    create: async () => {
                      throw new Error('disk dolu')
                    },
                  }
                : t[k],
          }),
        ),
      )) as any)
    const before = await snapshot()
    await expect(
      createOrder(db, { name: 'Ali', email: 'ali@example.com', cart: [{ productId: products[0].id, quantity: 2 }] }),
    ).rejects.toThrow('disk dolu')
    expect(await snapshot()).toEqual(before)
    expect(await db.customer.count()).toBe(0)
  })
})

describe('cancelOrderForCustomer', () => {
  beforeAll(() => db.$connect())
  afterAll(() => db.$disconnect())

  it('yalnızca siparişin sahibi iptal edebilir', async () => {
    await seedProducts(db, [])
    const order = async (email: string) =>
      db.order.create({ data: { customer: { create: { email, full_name: email } } } })
    const mine = await order('ali@example.com')
    const other = await order('ayse@example.com')

    expect(await cancelOrderForCustomer(db, other.id, mine.customerId)).toBeNull()
    expect((await db.order.findUnique({ where: { id: other.id } }))?.status).toBe('PENDING')

    expect(await cancelOrderForCustomer(db, 99999, mine.customerId)).toBeNull()
    expect(await cancelOrderForCustomer(db, NaN, mine.customerId)).toBeNull()

    expect((await cancelOrderForCustomer(db, mine.id, mine.customerId))?.status).toBe('CANCELLED')
  })
})
