'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatTL } from '@/utils/money'
import { LOW_STOCK_THRESHOLD } from '@/lib/config'
import { getLowStockProducts } from '@/lib/stock'

export default function AdminPage() {
  const router = useRouter()
  const [products, setProducts] = useState<any[]>([])
  const [saved, setSaved] = useState<any[]>([])
  const [msg, setMsg] = useState('')

  useEffect(() => {
    load()
  }, [])

  async function load() {
    const res = await fetch('/api/admin/products', { cache: 'no-store' })
    if (res.status === 401) return router.replace('/admin/login')
    const data = await res.json()
    setProducts(data)
    setSaved(data)
  }

  async function logout() {
    await fetch('/api/admin/login', { method: 'DELETE' })
    router.replace('/admin/login')
  }

  async function saveStock(p: any) {
    const res = await fetch('/api/admin/stock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: p.id, stock: p.stock }),
    })
    if (!res.ok) return setMsg(p.name + ' stoğu güncellenemedi')
    const updated = await res.json()
    setSaved((list) => list.map((x) => (x.id === updated.id ? updated : x)))
    setMsg(p.name + ' stoğu güncellendi')
  }

  async function savePrice(p: any) {
    await fetch('/api/admin/products', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: p.id, price: p.price }),
    })
    setMsg(p.name + ' fiyatı güncellendi')
  }

  function setField(id: number, field: string, value: any) {
    setProducts((list) => list.map((p) => (p.id === id ? { ...p, [field]: value } : p)))
  }

  const lowStock = getLowStockProducts(saved)
  const lowIds = new Set(lowStock.map((p) => p.id))

  return (
    <div>
      <h1>Ürün / Stok Yönetimi</h1>
      <button className="secondary" onClick={logout}>
        Çıkış
      </button>
      {msg && <div className="alert ok">{msg}</div>}
      {lowStock.length > 0 && (
        <div className="alert warn" role="status">
          <strong>Düşük stok ({LOW_STOCK_THRESHOLD} adet ve altı):</strong>
          <ul>
            {lowStock.map((p) => (
              <li key={p.id}>
                {p.name}: {p.stock} adet
              </li>
            ))}
          </ul>
        </div>
      )}
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Ürün</th>
            <th>Kategori</th>
            <th>Fiyat</th>
            <th>Stok</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className={lowIds.has(p.id) ? 'low-stock' : undefined}>
              <td>{p.id}</td>
              <td>{p.name}</td>
              <td>{p.category}</td>
              <td>
                <input
                  type="number"
                  step="0.01"
                  value={p.price}
                  onChange={(e) => setField(p.id, 'price', e.target.value)}
                  style={{ width: 100 }}
                />{' '}
                <button className="secondary" onClick={() => savePrice(p)}>
                  Kaydet
                </button>
                <div className="muted">{formatTL(Number(p.price))}</div>
              </td>
              <td>
                <input
                  type="number"
                  value={p.stock}
                  onChange={(e) => setField(p.id, 'stock', e.target.value)}
                  style={{ width: 80 }}
                />{' '}
                <button className="secondary" onClick={() => saveStock(p)}>
                  Kaydet
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
