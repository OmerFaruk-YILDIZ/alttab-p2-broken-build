import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { listCategories } from '@/lib/search'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(await listCategories(prisma))
}
