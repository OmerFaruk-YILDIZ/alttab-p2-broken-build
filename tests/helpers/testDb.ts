import { execSync } from 'child_process'
import { PrismaClient } from '@prisma/client'

export function createTestDb(name: string) {
  const url = `file:./test-${name}.db`
  execSync('npx prisma db push --skip-generate --force-reset', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'ignore',
  })
  return new PrismaClient({ datasources: { db: { url } } })
}

export async function seedProducts(db: PrismaClient, products: { name: string; price: number; stock: number }[]) {
  await db.orderItem.deleteMany()
  await db.order.deleteMany()
  await db.customer.deleteMany()
  await db.product.deleteMany()
  const created = []
  for (const p of products) created.push(await db.product.create({ data: p }))
  return created
}
