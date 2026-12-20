export type CheckoutResult =
  | { kind: 'success'; orderId: number }
  | { kind: 'field'; field: 'name' | 'email'; message: string }
  | { kind: 'stock'; message: string }
  | { kind: 'error'; message: string }

const GENERIC_ERROR = 'Sipariş oluşturulamadı, lütfen tekrar deneyin'

export function interpretOrderResponse(ok: boolean, status: number, body: any): CheckoutResult {
  const orderId = Number(body?.id)
  if (ok && Number.isInteger(orderId) && orderId > 0) return { kind: 'success', orderId }
  const message = !ok && typeof body?.error === 'string' && body.error ? body.error : GENERIC_ERROR
  if (!ok && (body?.field === 'name' || body?.field === 'email')) return { kind: 'field', field: body.field, message }
  if (status === 409) return { kind: 'stock', message }
  return { kind: 'error', message }
}

export async function submitOrder(input: { name: string; email: string }, fetcher: typeof fetch = fetch) {
  try {
    const res = await fetcher('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    return interpretOrderResponse(res.ok, res.status, await res.json().catch(() => null))
  } catch {
    return interpretOrderResponse(false, 0, null)
  }
}
