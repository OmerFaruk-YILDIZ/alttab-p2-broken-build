/**
 * Pricing
 *
 * Sepet, checkout ve sipariş tutarları yalnızca bu modül üzerinden hesaplanır.
 * Kurallar (lib/config.ts):
 *  - Ara toplam DISCOUNT_THRESHOLD üzerindeyse ara toplama DISCOUNT_RATE hacim indirimi uygulanır.
 *  - Kupon yüzdesi hacim indirimi sonrası tutara uygulanır.
 *  - KDV (TAX_RATE) indirimler düşüldükten sonraki tutar üzerinden hesaplanır.
 */
import { TAX_RATE, DISCOUNT_THRESHOLD, DISCOUNT_RATE } from './config'
import { round2 } from '@/utils/money'

export interface PriceLine {
  price: number
  quantity: number
}

export interface PriceResult {
  subtotal: number
  discount: number
  tax: number
  total: number
}

export function calculateTotal(lines: PriceLine[], couponPercent = 0): PriceResult {
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0)

  let discount = subtotal > DISCOUNT_THRESHOLD ? subtotal * DISCOUNT_RATE : 0
  discount += applyCoupon(subtotal - discount, couponPercent)

  const tax = (subtotal - discount) * TAX_RATE
  const total = subtotal - discount + tax

  return {
    subtotal: round2(subtotal),
    discount: round2(discount),
    tax: round2(tax),
    total: round2(total),
  }
}

export function applyCoupon(amount: number, percent: number) {
  if (percent <= 0 || percent > 100) return 0
  return (amount * percent) / 100
}
