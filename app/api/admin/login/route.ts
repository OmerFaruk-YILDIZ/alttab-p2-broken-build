import { NextResponse } from 'next/server'
import { verifyAdminPassword, AdminAuthNotConfiguredError } from '@/lib/auth'
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_MAX_AGE, createSessionToken } from '@/lib/session'

export async function POST(req: Request) {
  const body: any = await req.json().catch(() => ({}))
  try {
    if (!verifyAdminPassword(body.password)) {
      return NextResponse.json({ error: 'Hatalı şifre' }, { status: 401 })
    }
  } catch (err) {
    if (err instanceof AdminAuthNotConfiguredError) {
      console.error(err.message)
      return NextResponse.json({ error: 'Yönetici girişi yapılandırılmamış' }, { status: 503 })
    }
    throw err
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ADMIN_SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ADMIN_SESSION_MAX_AGE,
  })
  return res
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(ADMIN_SESSION_COOKIE)
  return res
}
