import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { getCustomerSession } from '@/lib/customer_session'
import { cancelOrderForCustomer, OrderError } from '@/lib/orders'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getCustomerSession()
  if (!session) return NextResponse.json({ error: 'Oturum bulunamadı' }, { status: 401 })
  const { id } = await params
  if (!session.orderIds.includes(Number(id))) {
    return NextResponse.json({ error: 'Sipariş bulunamadı' }, { status: 404 })
  }
  try {
    const order = await cancelOrderForCustomer(prisma, Number(id), session.customerId)
    if (!order) return NextResponse.json({ error: 'Sipariş bulunamadı' }, { status: 404 })
    return NextResponse.json(order)
  } catch (err) {
    if (err instanceof OrderError) return NextResponse.json({ error: err.message }, { status: err.status })
    console.error('cancel error', err)
    return NextResponse.json({ error: 'Sipariş iptal edilemedi, lütfen tekrar deneyin' }, { status: 500 })
  }
}
