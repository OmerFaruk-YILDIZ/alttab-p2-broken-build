'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function CancelOrderButton({ orderId }: { orderId: number }) {
  const router = useRouter()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  async function cancel() {
    if (!confirm('Siparişi iptal etmek istediğinize emin misiniz?')) return
    setSending(true)
    setError('')
    const res = await fetch(`/api/orders/${orderId}/cancel`, { method: 'POST' }).catch(() => null)
    if (res?.ok) return router.refresh()
    const data = await res?.json().catch(() => null)
    setError(data?.error || 'Sipariş iptal edilemedi, lütfen tekrar deneyin')
    setSending(false)
  }

  return (
    <div>
      <button className="danger" onClick={cancel} disabled={sending}>
        {sending ? 'İptal ediliyor...' : 'Siparişi iptal et'}
      </button>
      {error && (
        <div className="alert err" role="alert">
          {error}
        </div>
      )}
    </div>
  )
}
