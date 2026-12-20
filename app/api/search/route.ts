import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { searchProducts } from '@/lib/search'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  return NextResponse.json(
    await searchProducts(prisma, { q: searchParams.get('q'), category: searchParams.get('category') }),
  )
}
