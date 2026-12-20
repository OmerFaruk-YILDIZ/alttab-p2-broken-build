import type { PrismaClient } from '@prisma/client'
import type { CartLine } from '@/utils/cart_cookie'
import { calculateBreakdown } from '@/lib/pricing'
import { CouponError, findValidCoupon } from '@/lib/coupons'
import { isValidEmail } from '@/helpers/cartHelpers'

export class OrderError extends Error {
  constructor(
    public status: number,
    message: string,
    public field?: 'name' | 'email',
  ) {
    super(message)
  }
}

export type OrderInput = { name?: unknown; email?: unknown; cart: CartLine[]; couponCode?: string | null }

export function validateOrderInput(input: OrderInput) {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!name) throw new OrderError(400, 'Ad soyad boş olamaz', 'name')
  if (!isValidEmail(email)) throw new OrderError(400, 'Geçerli bir e-posta adresi girin', 'email')
  if (!input.cart.length) throw new OrderError(400, 'Sepetiniz boş')
  return { name, email }
}

export async function createOrder(db: PrismaClient, input: OrderInput) {
  const { name, email } = validateOrderInput(input)
  const { cart } = input

  return db.$transaction(async (tx) => {
    const products = await tx.product.findMany({ where: { id: { in: cart.map((c) => c.productId) } } })

    const lines = cart.map((c) => {
      const p = products.find((x) => x.id === c.productId)
      if (!p) throw new OrderError(400, `Sepetinizdeki bir ürün artık satışta değil (ürün #${c.productId})`)
      if (p.stock < c.quantity) {
        throw new OrderError(409, `Yetersiz stok: ${p.name} (stokta ${p.stock} adet var)`)
      }
      return { productId: p.id, name: p.name, price: p.price, quantity: c.quantity }
    })

    for (const l of lines) {
      const { count } = await tx.product.updateMany({
        where: { id: l.productId, stock: { gte: l.quantity } },
        data: { stock: { decrement: l.quantity } },
      })
      if (count === 0) throw new OrderError(409, `Yetersiz stok: ${l.name}`)
    }

    let coupon = null
    if (input.couponCode) {
      try {
        coupon = await findValidCoupon(tx, input.couponCode, calculateBreakdown(lines).subtotal)
      } catch (err) {
        throw err instanceof CouponError ? new OrderError(400, err.message) : err
      }
    }
    const totals = calculateBreakdown(lines, coupon?.percent)

    const customer = await tx.customer.upsert({
      where: { email },
      update: {},
      create: { email, full_name: name },
    })

    return tx.order.create({
      data: {
        customerId: customer.id,
        status: 'PENDING',
        subtotal: totals.subtotal,
        discount: totals.discount,
        couponCode: coupon?.code ?? null,
        couponDiscount: totals.couponDiscount,
        tax: totals.tax,
        total: totals.total,
        items: {
          create: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, unitPrice: l.price })),
        },
      },
    })
  })
}

const CANCEL_ERRORS: Record<string, string> = {
  SHIPPED: 'Kargoya verilmiş sipariş iptal edilemez',
  CANCELLED: 'Bu sipariş zaten iptal edilmiş',
}

export async function cancelOrderForCustomer(db: PrismaClient, orderId: number, customerId: number) {
  if (!Number.isInteger(orderId) || orderId <= 0) return null
  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: orderId, customerId }, include: { items: true } })
    if (!order) return null

    const { count } = await tx.order.updateMany({
      where: { id: orderId, customerId, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    })
    if (count === 0) {
      const current = await tx.order.findUnique({ where: { id: orderId } })
      throw new OrderError(409, CANCEL_ERRORS[current?.status ?? ''] ?? 'Bu sipariş iptal edilemez')
    }

    for (const item of order.items) {
      await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } })
    }
    return tx.order.findUnique({ where: { id: orderId } })
  })
}
