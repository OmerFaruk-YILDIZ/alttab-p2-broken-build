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

export interface PriceBreakdown extends PriceResult {
  volumeDiscount: number
  couponDiscount: number
}

export function calculateBreakdown(lines: PriceLine[], couponPercent = 0): PriceBreakdown {
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0)

  const volumeDiscount = subtotal > DISCOUNT_THRESHOLD ? subtotal * DISCOUNT_RATE : 0
  const couponDiscount = applyCoupon(subtotal - volumeDiscount, couponPercent)
  const discount = volumeDiscount + couponDiscount

  const tax = (subtotal - discount) * TAX_RATE
  const total = subtotal - discount + tax

  return {
    subtotal: round2(subtotal),
    volumeDiscount: round2(volumeDiscount),
    couponDiscount: round2(couponDiscount),
    discount: round2(discount),
    tax: round2(tax),
    total: round2(total),
  }
}

export function calculateTotal(lines: PriceLine[], couponPercent = 0): PriceResult {
  const { subtotal, discount, tax, total } = calculateBreakdown(lines, couponPercent)
  return { subtotal, discount, tax, total }
}

export function applyCoupon(amount: number, percent: number) {
  if (percent <= 0 || percent > 100) return 0
  return (amount * percent) / 100
}
