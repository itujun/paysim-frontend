import { PageHeader } from '@/components/page-header'
import { WebhookList } from '@/features/admin/components/webhook-list'

export default function WebhooksPage() {
  return (
    <>
      <PageHeader
        title="Webhook"
        description="Status pengiriman webhook ke semua merchant. Event gagal bisa dikirim ulang."
      />
      <WebhookList />
    </>
  )
}
