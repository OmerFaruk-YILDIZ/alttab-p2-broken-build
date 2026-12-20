import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { getCart, saveCouponCode, summarizeCart } from '@/lib/cart'
import { normalizeCouponCode } from '@/lib/coupons'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const body: any = await req.json().catch(() => ({}))
  const code = normalizeCouponCode(body.code)
  if (!code) return NextResponse.json({ error: 'Kupon kodu geçersiz.' }, { status: 400 })
  const summary = await summarizeCart(prisma, await getCart(), code)
  if (summary.couponError) return NextResponse.json({ error: summary.couponError }, { status: 400 })
  await saveCouponCode(code)
  return NextResponse.json(summary)
}

export async function DELETE() {
  await saveCouponCode(null)
  return NextResponse.json(await summarizeCart(prisma, await getCart(), ''))
}
