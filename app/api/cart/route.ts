import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { getCart, getCouponCode, saveCart, summarizeCart } from '@/lib/cart'
import { addToCart } from '@/utils/cart_cookie'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(await summarizeCart(prisma, await getCart(), await getCouponCode()))
}

export async function POST(req: Request) {
  const body: any = await req.json()
  const productId = Number(body.productId)
  const quantity = Number(body.quantity || 1)
  const lines = await getCart()
  await saveCart(addToCart(lines, productId, quantity))
  return NextResponse.json({ ok: true })
}

export async function PATCH(req: Request) {
  const body: any = await req.json()
  let lines = await getCart()
  lines = lines
    .map((l) => (l.productId === Number(body.productId) ? { ...l, quantity: Number(body.quantity) } : l))
    .filter((l) => l.quantity > 0)
  await saveCart(lines)
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const productId = searchParams.get('productId')
  if (!productId) {
    await saveCart([])
  } else {
    const lines = await getCart()
    await saveCart(lines.filter((l) => l.productId !== Number(productId)))
  }
  return NextResponse.json({ ok: true })
}
