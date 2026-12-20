import type { PrismaClient } from '@prisma/client'

export type SearchParams = { q?: string | null; category?: string | null }

export async function searchProducts(db: PrismaClient, params: SearchParams) {
  const q = (params.q || '').trim()
  const category = (params.category || '').trim()
  return db.product.findMany({
    where: {
      ...(category && { category }),
      ...(q && { OR: [{ name: { contains: q } }, { description: { contains: q } }] }),
    },
    orderBy: q ? { name: 'asc' } : { id: 'asc' },
  })
}

export async function listCategories(db: PrismaClient) {
  const rows = await db.product.findMany({ select: { category: true }, distinct: ['category'] })
  return rows.map((r) => r.category).sort((a, b) => a.localeCompare(b, 'tr'))
}
