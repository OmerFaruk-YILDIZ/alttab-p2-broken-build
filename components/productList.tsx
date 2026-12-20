'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { formatTL } from '@/utils/money'

export default function ProductList() {
  const [products, setProducts] = useState<any[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then(setCategories)
    search('', '')
  }, [])

  async function search(text: string, cat: string) {
    setLoading(true)
    const params = new URLSearchParams()
    if (text.trim()) params.set('q', text.trim())
    if (cat) params.set('category', cat)
    const res = await fetch('/api/search?' + params.toString())
    setProducts(await res.json())
    setLoading(false)
  }

  function onSearch(e: any) {
    e.preventDefault()
    search(q, category)
  }

  function onCategory(value: string) {
    setCategory(value)
    search(q, value)
  }

  return (
    <div>
      <form className="row" onSubmit={onSearch}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ürün ara..." style={{ flex: 1 }} />
        <select value={category} onChange={(e) => onCategory(e.target.value)} aria-label="Kategori">
          <option value="">Tümü</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button type="submit">Ara</button>
      </form>
      {loading && <p className="muted">Yükleniyor...</p>}
      {!loading && products.length === 0 && <p>Sonuç bulunamadı.</p>}
      <div className="grid">
        {products.map((p) => (
          <div className="card" key={p.id}>
            <h3>
              <Link href={'/products/' + p.id}>{p.name}</Link>
            </h3>
            <div className="muted">{p.category}</div>
            <div className="price">{formatTL(p.price)}</div>
            <div className="muted">Stok: {p.stock}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
