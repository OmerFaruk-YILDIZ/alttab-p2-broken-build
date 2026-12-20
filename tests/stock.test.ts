import { describe, it, expect } from 'vitest'
import { getLowStockProducts, isLowStock } from '@/lib/stock'
import { LOW_STOCK_THRESHOLD } from '@/lib/config'

const p = (name: string, stock: number) => ({ id: stock, name, stock })

describe('düşük stok', () => {
  it('eşik 5: 5 dahil, 6 hariç', () => {
    expect(LOW_STOCK_THRESHOLD).toBe(5)
    expect(isLowStock(5)).toBe(true)
    expect(isLowStock(6)).toBe(false)
    expect(isLowStock(0)).toBe(true)
  })

  it('yalnız düşük stokluları en az stoklu önce listeler', () => {
    const list = getLowStockProducts([p('Klavye', 4), p('Mouse', 40), p('Hub', 2), p('Sandalye', 1), p('Lamba', 6), p('Press', 5)])
    expect(list.map((x) => x.name)).toEqual(['Sandalye', 'Hub', 'Klavye', 'Press'])
  })

  it('düşük stoklu ürün yoksa boş liste döner', () => {
    expect(getLowStockProducts([p('Mouse', 40), p('Lamba', 6)])).toEqual([])
  })

  it('aynı stokta ada göre sıralar, girdiyi değiştirmez', () => {
    const input = [p('Termos', 3), { id: 99, name: 'Ayna', stock: 3 }]
    expect(getLowStockProducts(input).map((x) => x.name)).toEqual(['Ayna', 'Termos'])
    expect(input[0].name).toBe('Termos')
  })
})
