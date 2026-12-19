import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { calculateTotal } from '@/lib/pricing'

export async function POST(req: Request) {
  const body: any = await req.json()
  const items: any[] = body.items || []

  const products = await prisma.product.findMany({ where: { id: { in: items.map((i) => Number(i.id)) } } })

  const lines = items.flatMap((i) => {
    const p = products.find((x) => x.id === Number(i.id))
    return p ? [{ price: p.price, quantity: Number(i.qty) }] : []
  })

  return NextResponse.json(calculateTotal(lines))
}
