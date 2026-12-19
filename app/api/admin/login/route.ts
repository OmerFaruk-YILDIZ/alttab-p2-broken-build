import { NextResponse } from 'next/server'
import { verifyAdminPassword, AdminAuthNotConfiguredError } from '@/lib/auth'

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
  return NextResponse.json({ ok: true })
}
