'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { formatTL } from '@/utils/money'
import { formatOrderNo } from '@/helpers/cartHelpers'
import { CheckoutResult, submitOrder } from '@/lib/checkout_result'

export default function CheckoutPage() {
  const [items, setItems] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [coupon, setCoupon] = useState<{ code: string; percent: number } | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<CheckoutResult | null>(null)

  useEffect(() => {
    fetch('/api/cart', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items || [])
        setTotal(d.totals?.total || 0)
        setCoupon(d.coupon || null)
      })
  }, [])

  async function submit(e: any) {
    e.preventDefault()
    setSending(true)
    setResult(null)
    setResult(await submitOrder({ name, email }))
    setSending(false)
  }

  if (result?.kind === 'success') {
    return (
      <div className="alert ok">
        Siparişiniz alındı. Sipariş numaranız: <strong>{formatOrderNo(result.orderId)}</strong>.{' '}
        <Link href={'/orders/' + result.orderId}>Siparişi görüntüle</Link>
      </div>
    )
  }

  const fieldError = (field: 'name' | 'email') =>
    result?.kind === 'field' && result.field === field ? (
      <div className="field-error" role="alert">
        {result.message}
      </div>
    ) : null

  return (
    <div>
      <h1>Sipariş Oluştur</h1>
      <p>
        {items.length} kalem ürün — Ödenecek tutar: <strong>{formatTL(total)}</strong>
        {coupon && <span className="muted"> (kupon {coupon.code} uygulandı)</span>}
      </p>
      {(result?.kind === 'stock' || result?.kind === 'error') && (
        <div className="alert err" role="alert">
          {result.message}
          {result.kind === 'stock' && (
            <>
              {' '}
              <Link href="/cart">Sepete dön</Link>
            </>
          )}
        </div>
      )}
      <form onSubmit={submit} className="card" style={{ display: 'grid', gap: 10, maxWidth: 400 }} noValidate>
        <label>
          Ad Soyad
          <br />
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%' }} />
          {fieldError('name')}
        </label>
        <label>
          E-posta
          <br />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%' }} />
          {fieldError('email')}
        </label>
        <button type="submit" disabled={sending}>
          {sending ? 'Gönderiliyor...' : 'Siparişi onayla'}
        </button>
      </form>
    </div>
  )
}
