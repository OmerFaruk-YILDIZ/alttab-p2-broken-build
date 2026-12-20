import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createTestDb, seedProducts } from './helpers/testDb'
import { listCategories, searchProducts } from '@/lib/search'

const db = createTestDb('search')
const names = (list: { name: string }[]) => list.map((p) => p.name)

describe('ürün arama', () => {
  beforeAll(async () => {
    await db.$connect()
    await seedProducts(db, [])
    for (const p of [
      { name: 'Kahve Makinesi', description: 'espresso', price: 1000, stock: 3, category: 'mutfak' },
      { name: 'Kahve Çekirdeği', description: 'Brezilya', price: 300, stock: 10, category: 'mutfak' },
      { name: 'Kahve Kupası Termos', description: 'kamp için', price: 80, stock: 10, category: 'outdoor' },
      { name: 'Klavye', description: 'mekanik', price: 1300, stock: 4, category: 'elektronik' },
      { name: 'Mouse', description: 'kablosuz', price: 200, stock: 40, category: 'elektronik' },
    ])
      await db.product.create({ data: p })
  })
  afterAll(() => db.$disconnect())

  it('yalnız kategori: o kategorinin ürünleri', async () => {
    expect(names(await searchProducts(db, { category: 'elektronik' }))).toEqual(['Klavye', 'Mouse'])
  })

  it('metin + kategori birlikte uygulanır', async () => {
    expect(names(await searchProducts(db, { q: 'Kahve', category: 'mutfak' }))).toEqual(['Kahve Makinesi', 'Kahve Çekirdeği'].sort())
    expect(names(await searchProducts(db, { q: 'kamp', category: 'outdoor' }))).toEqual(['Kahve Kupası Termos'])
    expect(await searchProducts(db, { q: 'Klavye', category: 'mutfak' })).toEqual([])
  })

  it('olmayan kategori boş liste döner', async () => {
    expect(await searchProducts(db, { category: 'yok-boyle-bir-kategori' })).toEqual([])
  })

  it('"Tümü" (boş kategori) filtreyi kaldırır', async () => {
    expect(await searchProducts(db, { category: '' })).toHaveLength(5)
    expect(names(await searchProducts(db, { q: 'Kahve', category: null }))).toHaveLength(3)
  })

  it('arama metni SQL olarak yorumlanmaz', async () => {
    expect(await searchProducts(db, { q: "' OR 1=1 --" })).toEqual([])
  })

  it('kategoriler tekrarsız ve alfabetik', async () => {
    expect(await listCategories(db)).toEqual(['elektronik', 'mutfak', 'outdoor'])
  })
})
