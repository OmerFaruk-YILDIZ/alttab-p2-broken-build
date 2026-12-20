import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { getCart, getCouponCode, saveCart, saveCouponCode } from '@/lib/cart'
import { createOrder, OrderError } from '@/lib/orders'
import { getCustomerId, setCustomerSession } from '@/lib/customer_session'

export const dynamic = 'force-dynamic'

export async function GET() {
  const customerId = await getCustomerId()
  if (!customerId) return NextResponse.json({ error: 'Oturum bulunamadı' }, { status: 401 })
  const orders = await prisma.order.findMany({
    where: { customerId },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json(orders)
}

export async function POST(req: Request) {
  try {
    const body: any = await req.json().catch(() => ({}))
    const order = await createOrder(prisma, {
      name: body.name,
      email: body.email,
      cart: await getCart(),
      couponCode: await getCouponCode(),
    })

    // TODO: müşteriye e-posta gönder
    await saveCart([])
    await saveCouponCode(null)
    await setCustomerSession(order.customerId)

    return NextResponse.json({ id: order.id, total: order.total })
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message, field: err.field }, { status: err.status })
    }
    console.error('order error', err)
    return NextResponse.json({ error: 'Sipariş oluşturulamadı, lütfen tekrar deneyin' }, { status: 500 })
  }
}
