import { notFound } from 'next/navigation'
import prisma from '@/lib/db'
import { getCustomerId } from '@/lib/customer_session'
import { formatTL } from '@/utils/money'
import { order_status_label } from '@/utils/order_utils'
import { formatDate } from '@/helpers/date_helpers'
import CancelOrderButton from '@/components/cancel_order_button'

export const dynamic = 'force-dynamic'

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const orderId = Number(id)
  const customerId = await getCustomerId()
  if (!customerId || !Number.isInteger(orderId)) notFound()
  const order = await prisma.order.findFirst({
    where: { id: orderId, customerId },
    include: { items: { include: { product: true } }, customer: true },
  })
  if (!order) notFound()

  const subtotal = order.items.reduce((s, it) => s + it.unitPrice * it.quantity, 0)
  const kdv = Math.floor(subtotal * 0.2 * 100) / 100
  let indirim = 0
  if (subtotal > 1000) {
    indirim = Math.floor((subtotal + kdv) * 0.1 * 100) / 100
  }
  const genelToplam = Math.floor((subtotal + kdv - indirim) * 100) / 100

  return (
    <div>
      <h1>Sipariş #{order.id}</h1>
      <p className="muted">
        {formatDate(order.createdAt)} · {order.customer.full_name || order.customer.email} ·{' '}
        {order_status_label(order.status)}
      </p>
      <table>
        <thead>
          <tr>
            <th>Ürün</th>
            <th>Adet</th>
            <th>Birim</th>
            <th>Tutar</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((it) => (
            <tr key={it.id}>
              <td>{it.product.name}</td>
              <td>{it.quantity}</td>
              <td>{formatTL(it.unitPrice)}</td>
              <td>{formatTL(it.unitPrice * it.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="totals card">
        <div>
          <span>Ara toplam</span>
          <span>{formatTL(subtotal)}</span>
        </div>
        <div>
          <span>KDV</span>
          <span>{formatTL(kdv)}</span>
        </div>
        {indirim > 0 && (
          <div>
            <span>İndirim</span>
            <span>-{formatTL(indirim)}</span>
          </div>
        )}
        <div className="grand">
          <span>Genel toplam</span>
          <span>{formatTL(genelToplam)}</span>
        </div>
      </div>
      {order.status === 'PENDING' && <CancelOrderButton orderId={order.id} />}
    </div>
  )
}
