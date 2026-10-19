import { Navigate, useSearchParams } from 'react-router'

/**
 * Tujuan `callbacks.finish` Midtrans (`MIDTRANS_FINISH_URL` di backend). Midtrans menambahkan
 * `?order_id=..&status_code=..&transaction_status=..`; `order_id` top-up = id top-up. Status dari
 * query string TIDAK dipercaya (bisa diketik siapa pun) — halaman status membaca dari server.
 */
export default function TopupFinishPage() {
  const [params] = useSearchParams()
  const orderId = params.get('order_id')
  return <Navigate replace to={orderId ? `/user/topups/${encodeURIComponent(orderId)}` : '/user'} />
}
