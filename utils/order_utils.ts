import { TAX_RATE, DISCOUNT_THRESHOLD, DISCOUNT_RATE } from '@/lib/config'
import { round2 } from './money'

export type OrderLine = {
  productId?: number
  price: number
  quantity: number
}

export type OrderTotals = {
  subtotal: number
  tax: number
  discount: number
  total: number
}

export function calculateOrderTotal(lines: OrderLine[]): OrderTotals {
  let subtotal = 0
  lines.forEach((l) => {
    subtotal += l.price * l.quantity
  })

  const tax = subtotal * TAX_RATE
  let total = subtotal + tax

  let discount = 0
  if (subtotal > DISCOUNT_THRESHOLD) {
    discount = total * DISCOUNT_RATE
    total = total - discount
  }

  return {
    subtotal: round2(subtotal),
    tax: round2(tax),
    discount: round2(discount),
    total: round2(total),
  }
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
