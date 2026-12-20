import type { Coupon, Prisma, PrismaClient } from '@prisma/client'

type Db = PrismaClient | Prisma.TransactionClient

export class CouponError extends Error {}

export function normalizeCouponCode(code: unknown) {
  return typeof code === 'string' ? code.trim().toUpperCase() : ''
}

function formatLimit(amount: number) {
  return amount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺'
}

export function checkCoupon(coupon: Coupon | null, subtotal: number, now = new Date()): Coupon {
  if (!coupon || !coupon.active) throw new CouponError('Kupon kodu geçersiz.')
  if (coupon.expiresAt && coupon.expiresAt.getTime() < now.getTime()) throw new CouponError('Bu kuponun süresi dolmuş.')
  if (coupon.minTotal != null && subtotal < coupon.minTotal) {
    throw new CouponError(`Bu kupon ${formatLimit(coupon.minTotal)} ve üzeri siparişlerde geçerli.`)
  }
  return coupon
}

export async function findValidCoupon(db: Db, code: unknown, subtotal: number, now = new Date()) {
  const normalized = normalizeCouponCode(code)
  const coupon = normalized ? await db.coupon.findUnique({ where: { code: normalized } }) : null
  return checkCoupon(coupon, subtotal, now)
}
