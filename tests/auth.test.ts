import { describe, it, expect, afterEach, vi } from 'vitest'
import { verifyAdminPassword, AdminAuthNotConfiguredError } from '@/lib/auth'

describe('verifyAdminPassword', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('ADMIN_PASSWORD tanımlı değilse girişe izin vermez', () => {
    vi.stubEnv('ADMIN_PASSWORD', '')
    expect(() => verifyAdminPassword('herhangi')).toThrow(AdminAuthNotConfiguredError)
  })

  it('doğru şifreyi kabul eder, yanlışı ve eski şifreyi reddeder', () => {
    vi.stubEnv('ADMIN_PASSWORD', 'test-sifre')
    expect(verifyAdminPassword('test-sifre')).toBe(true)
    expect(verifyAdminPassword('yanlis')).toBe(false)
    expect(verifyAdminPassword('eski-sifre')).toBe(false)
    expect(verifyAdminPassword(undefined)).toBe(false)
  })
})
