import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { middleware } from '@/middleware'
import { POST as login } from '@/app/api/admin/login/route'
import { ADMIN_SESSION_COOKIE, createSessionToken, verifySessionToken } from '@/lib/session'

const req = (path: string, init?: { method?: string; cookie?: string }) =>
  new NextRequest('http://localhost' + path, {
    method: init?.method || 'GET',
    headers: init?.cookie ? { cookie: `${ADMIN_SESSION_COOKIE}=${init.cookie}` } : {},
  })

describe('admin middleware', () => {
  beforeEach(() => vi.stubEnv('ADMIN_PASSWORD', 'test-sifre'))
  afterEach(() => vi.unstubAllEnvs())

  it('girişsiz /admin giriş sayfasına yönlendirilir', async () => {
    const res = await middleware(req('/admin'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('http://localhost/admin/login')
  })

  it('girişsiz admin API istekleri 401 döner', async () => {
    for (const path of ['/api/admin/stock', '/api/admin/products']) {
      const res = await middleware(req(path, { method: 'POST' }))
      expect(res.status).toBe(401)
    }
  })

  it('sahte veya süresi dolmuş cookie reddedilir', async () => {
    expect((await middleware(req('/api/admin/stock', { cookie: '9999999999999.abc' }))).status).toBe(401)
    const expired = await createSessionToken(Date.now() - 9 * 60 * 60 * 1000)
    expect((await middleware(req('/api/admin/stock', { cookie: expired }))).status).toBe(401)
  })

  it('şifre değişince eski oturum geçersiz olur', async () => {
    const token = await createSessionToken()
    vi.stubEnv('ADMIN_PASSWORD', 'yeni-sifre')
    expect(await verifySessionToken(token)).toBe(false)
  })

  it('login sayfası ve login API korumasız', async () => {
    expect((await middleware(req('/admin/login'))).headers.get('x-middleware-next')).toBe('1')
    expect((await middleware(req('/api/admin/login', { method: 'POST' }))).headers.get('x-middleware-next')).toBe('1')
  })

  it('yanlış şifre 401 döner ve cookie set edilmez', async () => {
    const res = await login(new Request('http://localhost/api/admin/login', { method: 'POST', body: '{"password":"x"}' }))
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('doğru şifreyle alınan httpOnly cookie ile admin uçlarına erişilir', async () => {
    const res = await login(
      new Request('http://localhost/api/admin/login', { method: 'POST', body: '{"password":"test-sifre"}' }),
    )
    expect(res.status).toBe(200)
    const setCookie = res.headers.get('set-cookie')!
    expect(setCookie).toMatch(/HttpOnly/i)
    const token = setCookie.split(';')[0].split('=')[1]
    expect((await middleware(req('/admin', { cookie: token }))).headers.get('x-middleware-next')).toBe('1')
    expect((await middleware(req('/api/admin/stock', { method: 'POST', cookie: token }))).headers.get('x-middleware-next')).toBe('1')
  })
})
