import type { PrismaClient } from '@prisma/client'
import type { CartLine } from '@/utils/cart_cookie'
import { calculateOrderTotal } from '@/utils/order_utils'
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

export type OrderInput = { name?: unknown; email?: unknown; cart: CartLine[] }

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

  const products = await db.product.findMany({ where: { id: { in: cart.map((c) => c.productId) } } })

  const lines = cart.map((c) => {
    const p = products.find((x) => x.id === c.productId)
    if (!p) throw new OrderError(400, `Sepetinizdeki bir ürün artık satışta değil (ürün #${c.productId})`)
    if (p.stock < c.quantity) {
      throw new OrderError(409, `Yetersiz stok: ${p.name} (stokta ${p.stock} adet var)`)
    }
    return { productId: p.id, price: p.price, quantity: c.quantity, currentStock: p.stock }
  })

  const totals = calculateOrderTotal(lines)

  const customer = await db.customer.upsert({
    where: { email },
    update: {},
    create: { email, full_name: name },
  })

  const order = await db.order.create({
    data: {
      customerId: customer.id,
      status: 'PENDING',
      subtotal: totals.subtotal,
      discount: totals.discount,
      tax: totals.tax,
      total: totals.total,
      items: {
        create: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, unitPrice: l.price })),
      },
    },
  })

  for (const l of lines) {
    await db.product.update({
      where: { id: l.productId },
      data: { stock: l.currentStock - l.quantity },
    })
  }

  return order
}
