import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import prisma from '@/lib/db'
import { getCart, saveCart } from '@/lib/cart'
import { createOrder, OrderError } from '@/lib/orders'
import { CUSTOMER_COOKIE, DEFAULT_CUSTOMER_ID } from '@/lib/config'

export const dynamic = 'force-dynamic'

export async function GET() {
  const store = await cookies()
  const customerId = Number(store.get(CUSTOMER_COOKIE)?.value || DEFAULT_CUSTOMER_ID)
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
    const order = await createOrder(prisma, { name: body.name, email: body.email, cart: await getCart() })

    // TODO: müşteriye e-posta gönder
    await saveCart([])
    const store = await cookies()
    store.set(CUSTOMER_COOKIE, String(order.customerId), { path: '/' })

    return NextResponse.json({ id: order.id, total: order.total })
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message, field: err.field }, { status: err.status })
    }
    console.error('order error', err)
    return NextResponse.json({ error: 'Sipariş oluşturulamadı, lütfen tekrar deneyin' }, { status: 500 })
  }
}
