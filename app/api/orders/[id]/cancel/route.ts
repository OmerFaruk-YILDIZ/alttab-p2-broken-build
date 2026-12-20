import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { getCustomerId } from '@/lib/customer_session'
import { cancelOrderForCustomer, OrderError } from '@/lib/orders'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const customerId = await getCustomerId()
  if (!customerId) return NextResponse.json({ error: 'Oturum bulunamadı' }, { status: 401 })
  const { id } = await params
  try {
    const order = await cancelOrderForCustomer(prisma, Number(id), customerId)
    if (!order) return NextResponse.json({ error: 'Sipariş bulunamadı' }, { status: 404 })
    return NextResponse.json(order)
  } catch (err) {
    if (err instanceof OrderError) return NextResponse.json({ error: err.message }, { status: err.status })
    console.error('cancel error', err)
    return NextResponse.json({ error: 'Sipariş iptal edilemedi, lütfen tekrar deneyin' }, { status: 500 })
  }
}
