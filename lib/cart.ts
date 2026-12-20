import { cookies } from 'next/headers'
import type { PrismaClient } from '@prisma/client'
import { CART_COOKIE, COUPON_COOKIE } from './config'
import { parseCart, serializeCart, CartLine } from '@/utils/cart_cookie'
import { calculateBreakdown } from './pricing'
import { CouponError, findValidCoupon, normalizeCouponCode } from './coupons'

export async function getCart(): Promise<CartLine[]> {
  const store = await cookies()
  return parseCart(store.get(CART_COOKIE)?.value)
}

export async function saveCart(lines: CartLine[]) {
  const store = await cookies()
  store.set(CART_COOKIE, serializeCart(lines), { path: '/', maxAge: 60 * 60 * 24 * 7 })
}

export async function getCouponCode() {
  const store = await cookies()
  return normalizeCouponCode(store.get(COUPON_COOKIE)?.value)
}

export async function saveCouponCode(code: string | null) {
  const store = await cookies()
  if (code) store.set(COUPON_COOKIE, code, { path: '/', maxAge: 60 * 60 * 24 * 7, sameSite: 'lax' })
  else store.delete(COUPON_COOKIE)
}

export async function summarizeCart(db: PrismaClient, lines: CartLine[], couponCode: string, now = new Date()) {
  const products = await db.product.findMany({ where: { id: { in: lines.map((l) => l.productId) } } })
  const items = lines.flatMap((l) => {
    const product = products.find((p) => p.id === l.productId)
    return product ? [{ ...l, product }] : []
  })
  const priceLines = items.map((i) => ({ price: i.product.price, quantity: i.quantity }))
  const { subtotal } = calculateBreakdown(priceLines)

  let coupon: { code: string; percent: number } | null = null
  let couponError: string | null = null
  if (couponCode) {
    try {
      const c = await findValidCoupon(db, couponCode, subtotal, now)
      coupon = { code: c.code, percent: c.percent }
    } catch (err) {
      if (!(err instanceof CouponError)) throw err
      couponError = err.message
    }
  }

  return { items, coupon, couponCode: couponCode || null, couponError, totals: calculateBreakdown(priceLines, coupon?.percent) }
}
