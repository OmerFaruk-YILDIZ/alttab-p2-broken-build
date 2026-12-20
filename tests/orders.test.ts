import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest'
import { createTestDb, seedProducts } from './helpers/testDb'
import { cancelOrderForCustomer, createOrder, OrderError } from '@/lib/orders'

const db = createTestDb('orders')
const realTransaction = db.$transaction.bind(db)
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
    if (typeof db.$transaction !== 'function') (db as any).$transaction = realTransaction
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
  beforeEach(async () => {
    products = await seedProducts(db, [
      { name: 'Kahve', price: 100, stock: 5 },
      { name: 'Termos', price: 50, stock: 1 },
    ])
  })

  const place = (email = 'ali@example.com') =>
    createOrder(db, {
      name: 'Ali',
      email,
      cart: [
        { productId: products[0].id, quantity: 2 },
        { productId: products[1].id, quantity: 1 },
      ],
    })

  it('hazırlanan sipariş iptal edilir ve her ürünün adedi stoğa geri eklenir', async () => {
    const order = await place()
    expect((await snapshot()).stock).toEqual([3, 0])
    expect((await cancelOrderForCustomer(db, order.id, order.customerId))?.status).toBe('CANCELLED')
    expect((await snapshot()).stock).toEqual([5, 1])
  })

  it('aynı sipariş iki kez iptal edilemez, stok iki kez artmaz', async () => {
    const order = await place()
    await cancelOrderForCustomer(db, order.id, order.customerId)
    await expectOrderError(cancelOrderForCustomer(db, order.id, order.customerId), 409, /zaten iptal/)
    expect((await snapshot()).stock).toEqual([5, 1])
  })

  it('eşzamanlı iki iptalden yalnızca biri başarılı olur', async () => {
    const order = await place()
    const results = await Promise.allSettled([
      cancelOrderForCustomer(db, order.id, order.customerId),
      cancelOrderForCustomer(db, order.id, order.customerId),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await snapshot()).stock).toEqual([5, 1])
  })

  it('kargodaki sipariş iptal edilemez, stok değişmez', async () => {
    const order = await place()
    await db.order.update({ where: { id: order.id }, data: { status: 'SHIPPED' } })
    await expectOrderError(cancelOrderForCustomer(db, order.id, order.customerId), 409, /Kargoya verilmiş/)
    expect((await db.order.findUnique({ where: { id: order.id } }))?.status).toBe('SHIPPED')
    expect((await snapshot()).stock).toEqual([3, 0])
  })

  it('başkasının siparişi veya olmayan sipariş bulunamaz, hiçbir şey değişmez', async () => {
    const mine = await place('ali@example.com')
    const other = await createOrder(db, {
      name: 'Ayşe',
      email: 'ayse@example.com',
      cart: [{ productId: products[0].id, quantity: 1 }],
    })
    const before = await snapshot()

    expect(await cancelOrderForCustomer(db, other.id, mine.customerId)).toBeNull()
    expect((await db.order.findUnique({ where: { id: other.id } }))?.status).toBe('PENDING')
    expect(await cancelOrderForCustomer(db, 99999, mine.customerId)).toBeNull()
    expect(await cancelOrderForCustomer(db, NaN, mine.customerId)).toBeNull()
    expect(await snapshot()).toEqual(before)
  })
})
