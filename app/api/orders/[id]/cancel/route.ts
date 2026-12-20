import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { getCustomerId } from '@/lib/customer_session'
import { cancelOrderForCustomer } from '@/lib/orders'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const customerId = await getCustomerId()
  if (!customerId) return NextResponse.json({ error: 'Oturum bulunamadı' }, { status: 401 })
  const { id } = await params
  const order = await cancelOrderForCustomer(prisma, Number(id), customerId)
  if (!order) return NextResponse.json({ error: 'Sipariş bulunamadı' }, { status: 404 })
  return NextResponse.json(order)
}
