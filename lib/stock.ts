import { LOW_STOCK_THRESHOLD } from './config'

export function isLowStock(stock: number) {
  return Number(stock) <= LOW_STOCK_THRESHOLD
}

export function getLowStockProducts<T extends { name: string; stock: number }>(products: T[]): T[] {
  return products
    .filter((p) => isLowStock(p.stock))
    .sort((a, b) => Number(a.stock) - Number(b.stock) || a.name.localeCompare(b.name, 'tr'))
}
