import { timingSafeEqual } from 'crypto'

export class AdminAuthNotConfiguredError extends Error {
  constructor() {
    super('ADMIN_PASSWORD ortam değişkeni tanımlı değil; yönetici girişi devre dışı.')
  }
}

export function verifyAdminPassword(input: unknown): boolean {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected) throw new AdminAuthNotConfiguredError()
  if (typeof input !== 'string') return false
  const a = Buffer.from(input)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
