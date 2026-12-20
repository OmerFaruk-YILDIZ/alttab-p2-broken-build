'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { formatTL } from '@/utils/money'
import { TAX_RATE, DISCOUNT_RATE } from '@/lib/config'

export default function CartPage() {
  const [cart, setCart] = useState<any>(null)
  const [code, setCode] = useState('')
  const [couponMsg, setCouponMsg] = useState('')

  async function load() {
    const res = await fetch('/api/cart', { cache: 'no-store' })
    setCart(await res.json())
  }

  async function applyCoupon(e: any) {
    e.preventDefault()
    const res = await fetch('/api/cart/coupon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return setCouponMsg(data.error || 'Kupon uygulanamadı.')
    setCouponMsg('')
    setCode('')
    setCart(data)
  }

  async function removeCoupon() {
    const res = await fetch('/api/cart/coupon', { method: 'DELETE' })
    setCouponMsg('')
    setCart(await res.json())
  }

  useEffect(() => {
    load()
  }, [])

  async function updateQty(productId: number, quantity: number) {
    await fetch('/api/cart', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, quantity }),
    })
    load()
  }

  async function remove(productId: number) {
    await fetch('/api/cart?productId=' + productId, { method: 'DELETE' })
    load()
  }

  if (!cart) return <p className="muted">Yükleniyor...</p>
  const items: any[] = cart.items || []
  if (items.length === 0)
    return (
      <div>
        <h1>Sepet</h1>
        <p>
          Sepetiniz boş. <Link href="/">Alışverişe başla</Link>
        </p>
      </div>
    )

  const { totals, coupon, couponCode, couponError } = cart

  return (
    <div>
      <h1>Sepet</h1>
      <table>
        <thead>
          <tr>
            <th>Ürün</th>
            <th>Birim</th>
            <th>Adet</th>
            <th>Tutar</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.productId}>
              <td>{i.product.name}</td>
              <td>{formatTL(i.product.price)}</td>
              <td>
                <input
                  type="number"
                  min={0}
                  value={i.quantity}
                  onChange={(e) => updateQty(i.productId, Number(e.target.value))}
                  style={{ width: 70 }}
                />
              </td>
              <td>{formatTL(i.product.price * i.quantity)}</td>
              <td>
                <button className="secondary" onClick={() => remove(i.productId)}>
                  Sil
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="totals card">
        <div>
          <span>Ara toplam</span>
          <span>{formatTL(totals.subtotal)}</span>
        </div>
        {totals.volumeDiscount > 0 && (
          <div>
            <span>İndirim (%{DISCOUNT_RATE * 100})</span>
            <span>-{formatTL(totals.volumeDiscount)}</span>
          </div>
        )}
        {coupon && (
          <div>
            <span>
              Kupon {coupon.code} (%{coupon.percent}){' '}
              <button type="button" className="link" onClick={removeCoupon}>
                kaldır
              </button>
            </span>
            <span>-{formatTL(totals.couponDiscount)}</span>
          </div>
        )}
        <div>
          <span>KDV (%{TAX_RATE * 100})</span>
          <span>{formatTL(totals.tax)}</span>
        </div>
        <div className="grand">
          <span>Toplam</span>
          <span>{formatTL(totals.total)}</span>
        </div>
        {!coupon && (
          <form className="coupon" onSubmit={applyCoupon}>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kupon kodu" aria-label="Kupon kodu" />
            <button type="submit" className="secondary">
              Uygula
            </button>
          </form>
        )}
        {(couponMsg || (couponCode && couponError)) && (
          <div className="alert err" role="alert">
            {couponMsg || couponError}{' '}
            {!couponMsg && (
              <button type="button" className="link" onClick={removeCoupon}>
                Kuponu kaldır
              </button>
            )}
          </div>
        )}
        <Link href="/checkout">
          <button style={{ width: '100%', marginTop: 10 }}>Siparişi tamamla</button>
        </Link>
      </div>
    </div>
  )
}
