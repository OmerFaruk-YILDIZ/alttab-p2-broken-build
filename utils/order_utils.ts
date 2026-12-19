import { calculateTotal, PriceResult } from '@/lib/pricing'

export type OrderLine = {
  productId?: number
  price: number
  quantity: number
}

export type OrderTotals = PriceResult

export function calculateOrderTotal(lines: OrderLine[]): OrderTotals {
  return calculateTotal(lines)
}

export function order_status_label(status: string) {
  switch (status) {
    case 'PENDING':
      return 'Hazırlanıyor'
    case 'SHIPPED':
      return 'Kargoda'
    case 'CANCELLED':
      return 'İptal edildi'
    default:
      return status
  }
}
