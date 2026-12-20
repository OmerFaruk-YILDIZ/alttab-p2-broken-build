import Link from 'next/link'
import prisma from '@/lib/db'
import { formatTL } from '@/utils/money'
import { order_status_label } from '@/utils/order_utils'
import { formatDate } from '@/helpers/date_helpers'
import { getCustomerId } from '@/lib/customer_session'

export const dynamic = 'force-dynamic'

export default async function OrdersPage() {
  const customerId = await getCustomerId()

  const orders = customerId
    ? await prisma.order.findMany({
        where: { customerId },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
      })
    : []

  return (
    <div>
      <h1>Siparişlerim</h1>
      {orders.length === 0 && <p>Henüz siparişiniz yok.</p>}
      {orders.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>No</th>
              <th>Tarih</th>
              <th>Kalem</th>
              <th>Durum</th>
              <th>Toplam</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link href={'/orders/' + o.id}>#{o.id}</Link>
                </td>
                <td>{formatDate(o.createdAt)}</td>
                <td>{o.items.length}</td>
                <td>{order_status_label(o.status)}</td>
                <td>{formatTL(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
