import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRoundIcon, RefreshCwIcon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'

import { CopyButton } from '@/components/copy-button'
import { FormAlert } from '@/components/form/form-alert'
import { QueryError } from '@/components/query-error'
import { SecretValue } from '@/components/secret-value'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { rotateWebhookSecret } from '@/features/merchant/api'
import { merchantKeys, merchantProfileQuery } from '@/features/merchant/queries'
import { useCountdown } from '@/hooks/use-countdown'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/datetime'
import { errorMessage } from '@/lib/error-message'
import { formatIDR } from '@/lib/money'

/** Saldo merchant (selalu dari server) + integrasi: callback URL & secret webhook. */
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
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Callback URL (webhook)</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 rounded-md border bg-muted px-3 py-2 font-mono text-xs break-all">
                  {data.callback_url}
                </code>
                <CopyButton
                  value={data.callback_url}
                  label="Salin callback URL"
                  successMessage="Callback URL disalin"
                />
              </div>
            </div>
            <WebhookSecretSection configured={data.webhook_secret_configured} />
          </>
        )}
      </CardContent>
    </Card>
  )
}

type RotateStep = { kind: 'idle' } | { kind: 'confirm' } | { kind: 'shown'; secret: string }

/** Rotasi secret webhook: konfirmasi dulu (secret lama langsung mati), secret baru tampil sekali. */
function WebhookSecretSection({ configured }: { configured: boolean }) {
  const [step, setStep] = useState<RotateStep>({ kind: 'idle' })
  const queryClient = useQueryClient()
  const rateLimit = useCountdown()
  const rotate = useMutation({
    mutationFn: rotateWebhookSecret,
    onSuccess: ({ webhook_secret }) => {
      setStep({ kind: 'shown', secret: webhook_secret })
      void queryClient.invalidateQueries({ queryKey: merchantKeys.profile() })
    },
    onError: (err) => {
      if (isApiError(err, ErrorCode.RateLimited)) rateLimit.start(err.retryAfter ?? 60)
    },
  })

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">Webhook secret</p>
        {configured ? (
          <Badge variant="outline">Terpasang</Badge>
        ) : (
          <Badge variant="destructive">Belum ada</Badge>
        )}
      </div>
      {!configured && step.kind !== 'shown' && (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>Webhook tidak dikirim</AlertTitle>
          <AlertDescription>
            Akun ini belum punya webhook secret — buat sekarang agar notifikasi pembayaran terkirim.
          </AlertDescription>
        </Alert>
      )}

      {step.kind === 'shown' ? (
        <Alert>
          <KeyRoundIcon aria-hidden />
          <AlertTitle>Secret baru — simpan sekarang</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>Hanya ditampilkan sekali. Secret lama sudah tidak berlaku.</p>
            <SecretValue label="Webhook secret" value={step.secret} />
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setStep({ kind: 'idle' })
              }}
            >
              Sudah saya simpan
            </Button>
          </AlertDescription>
        </Alert>
      ) : step.kind === 'confirm' ? (
        <Alert>
          <RefreshCwIcon aria-hidden />
          <AlertTitle>Buat secret baru?</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>
              Secret lama <strong>langsung tidak berlaku</strong> — webhook berikutnya (termasuk
              retry yang tertunda) ditandatangani dengan secret baru. Perbarui server kamu segera.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={rotate.isPending}
                onClick={() => {
                  setStep({ kind: 'idle' })
                }}
              >
                Batal
              </Button>
              <Button
                size="sm"
                disabled={rotate.isPending || rateLimit.secondsLeft > 0}
                onClick={() => {
                  rotate.mutate()
                }}
              >
                {rotate.isPending ? 'Membuat…' : 'Ya, buat secret baru'}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            rotate.reset()
            setStep({ kind: 'confirm' })
          }}
        >
          <RefreshCwIcon aria-hidden />
          {configured ? 'Rotate secret' : 'Buat secret'}
        </Button>
      )}
      <FormAlert
        message={
          rotate.error && !isApiError(rotate.error, ErrorCode.RateLimited)
            ? errorMessage(rotate.error)
            : undefined
        }
        retryIn={rateLimit.secondsLeft}
      />
    </div>
  )
}
