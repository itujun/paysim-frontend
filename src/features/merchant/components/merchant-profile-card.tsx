import { useQuery, useQueryClient } from '@tanstack/react-query'
import { TriangleAlertIcon } from 'lucide-react'

import { QueryError } from '@/components/query-error'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { rotateApiKey, rotateWebhookSecret } from '@/features/merchant/api'
import { CallbackUrlSection } from '@/features/merchant/components/callback-url-section'
import { RotateCredential } from '@/features/merchant/components/rotate-credential'
import { merchantKeys, merchantProfileQuery } from '@/features/merchant/queries'
import { formatDateTime } from '@/lib/datetime'
import { formatIDR } from '@/lib/money'

/** Saldo merchant (selalu dari server) + integrasi: callback URL, secret webhook, API key. */
export function MerchantProfileCard() {
  const { data, error, isPending, refetch } = useQuery(merchantProfileQuery())

  if (error) {
    return (
      <QueryError
        title="Profil merchant gagal dimuat"
        error={error}
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardDescription>Saldo merchant</CardDescription>
        <CardTitle>
          {isPending ? (
            <Skeleton className="h-9 w-48" aria-label="Memuat saldo" />
          ) : (
            <p className="font-heading text-3xl font-semibold tabular-nums" aria-live="polite">
              {formatIDR(data.balance)}
            </p>
          )}
        </CardTitle>
        {!isPending && (
          <CardDescription className="text-xs">
            {data.business_name} · diperbarui {formatDateTime(data.updated_at)}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {isPending ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          <>
            <CallbackUrlSection current={data.callback_url} />
            <WebhookSecretSection configured={data.webhook_secret_configured} />
            <RotateCredential
              label="API key"
              buttonLabel="Buat API key baru"
              notice={
                <p className="text-xs text-muted-foreground">
                  Untuk Payment API (<code>Authorization: Bearer psk_…</code>). Server hanya
                  menyimpan hash-nya, jadi key tidak bisa ditampilkan ulang — buat baru bila hilang.
                </p>
              }
              consequence={
                <>
                  API key lama <strong>langsung ditolak</strong> Payment API. Perbarui konfigurasi
                  server kamu dengan key baru.
                </>
              }
              rotate={async () => (await rotateApiKey()).api_key}
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}

/** Secret HMAC webhook: rotasi = secret lama langsung mati (termasuk untuk retry tertunda). */
function WebhookSecretSection({ configured }: { configured: boolean }) {
  const queryClient = useQueryClient()
  return (
    <RotateCredential
      label="Webhook secret"
      noun="secret"
      status={
        configured ? (
          <Badge variant="outline">Terpasang</Badge>
        ) : (
          <Badge variant="destructive">Belum ada</Badge>
        )
      }
      notice={
        !configured && (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>Webhook tidak dikirim</AlertTitle>
            <AlertDescription>
              Akun ini belum punya webhook secret — buat sekarang agar notifikasi pembayaran
              terkirim.
            </AlertDescription>
          </Alert>
        )
      }
      buttonLabel={configured ? 'Rotate secret' : 'Buat secret'}
      consequence={
        <>
          Secret lama <strong>langsung tidak berlaku</strong> — webhook berikutnya (termasuk retry
          yang tertunda) ditandatangani dengan secret baru. Perbarui server kamu segera.
        </>
      }
      rotate={async () => (await rotateWebhookSecret()).webhook_secret}
      onRotated={() => {
        void queryClient.invalidateQueries({ queryKey: merchantKeys.profile() })
      }}
    />
  )
}
