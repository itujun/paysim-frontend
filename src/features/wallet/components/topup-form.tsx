import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlertIcon, FlaskConicalIcon, ShieldCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { FormAlert } from '@/components/form/form-alert'
import { TextField } from '@/components/form/text-field'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { configKeys, useSimulatedTopupEnabled } from '@/features/config/queries'
import { createTopup, simulateTopup } from '@/features/wallet/api'
import { walletKeys } from '@/features/wallet/queries'
import {
  MAX_TOPUP_RUPIAH,
  MIN_TOPUP_RUPIAH,
  TOPUP_PRESETS,
  topupSchema,
} from '@/features/wallet/schemas'
import type { TopupInput, TopupValues } from '@/features/wallet/schemas'
import { useIdempotencyKey } from '@/hooks/use-idempotency-key'
import { useServerErrors } from '@/hooks/use-server-errors'
import type { ServerFieldMap } from '@/hooks/use-server-errors'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { redirectTo } from '@/lib/browser'
import { formatIDR, formatRupiah } from '@/lib/money'

export type TopupMethod = 'midtrans' | 'simulated'

/** `?via=simulasi` memilih jalur simulasi (tautan dari tombol dashboard). */
export const SIMULATED_VIA = 'simulasi'

const thousands = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
const serverFields: ServerFieldMap<TopupInput> = { amount: 'amount' }

export function TopupForm() {
  const simulatedEnabled = useSimulatedTopupEnabled()
  const [params, setParams] = useSearchParams()
  // Flag mati (atau belum termuat) → hanya Midtrans, walau URL meminta simulasi.
  const method: TopupMethod =
    simulatedEnabled && params.get('via') === SIMULATED_VIA ? 'simulated' : 'midtrans'
  const setMethod = (m: TopupMethod) => {
    setParams(m === 'simulated' ? { via: SIMULATED_VIA } : {}, { replace: true })
  }

  const form = useForm<TopupInput, unknown, TopupValues>({
    resolver: zodResolver(topupSchema),
    defaultValues: { amount: '' },
  })
  const serverErrors = useServerErrors(form, serverFields)
  const [gatewayDown, setGatewayDown] = useState(false)
  const idempotency = useIdempotencyKey()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const midtrans = useMutation({
    mutationFn: ({ amount }: TopupValues) => createTopup(amount),
    // Tetap "memproses" sampai browser pindah ke halaman Midtrans.
    onSuccess: (topup) => {
      redirectTo(topup.redirect_url)
    },
    onError: (err) => {
      if (isApiError(err, ErrorCode.PaymentGatewayError)) {
        setGatewayDown(true)
        return
      }
      serverErrors.handle(err)
    },
  })

  const simulate = useMutation({
    // Key dibuat saat submit dan dipakai ulang selama nominal sama (retry 409/429/503/jaringan).
    mutationFn: ({ amount }: TopupValues) => simulateTopup(amount, idempotency.keyFor({ amount })),
    onSuccess: ({ data, replayed }) => {
      idempotency.reset()
      void queryClient.invalidateQueries({ queryKey: walletKeys.all })
      // Replay = hasil request sebelumnya; halaman status yang menampilkan hasilnya.
      if (!replayed) toast.success(`Top-up simulasi ${formatIDR(data.amount)} berhasil`)
      void navigate(`/user/topups/${data.topup_id}`)
    },
    onError: (err) => {
      idempotency.settle(err)
      // Route hilang = flag dimatikan setelah halaman dimuat → muat ulang sinyal fitur.
      if (isApiError(err, ErrorCode.NotFound)) {
        void queryClient.invalidateQueries({ queryKey: configKeys.all })
        form.setError('root.server', {
          type: 'server',
          message: 'Top-up simulasi sedang tidak tersedia. Gunakan Midtrans.',
        })
        return
      }
      serverErrors.handle(err)
    },
  })

  const busy = midtrans.isPending || midtrans.isSuccess || simulate.isPending
  const simulated = method === 'simulated'

  return (
    <form
      noValidate
      onSubmit={(e) => {
        void form.handleSubmit((values) => {
          setGatewayDown(false)
          if (simulated) simulate.mutate(values)
          else midtrans.mutate(values)
        })(e)
      }}
    >
      <FieldGroup>
        {simulatedEnabled && (
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Metode top-up"
            className="w-full"
            value={method}
            disabled={busy}
            onValueChange={(value: TopupMethod | '') => {
              if (value !== '') setMethod(value)
            }}
          >
            <ToggleGroupItem value="midtrans" className="flex-1">
              Midtrans
            </ToggleGroupItem>
            <ToggleGroupItem value="simulated" className="flex-1">
              Simulasi Instan
            </ToggleGroupItem>
          </ToggleGroup>
        )}

        {simulated ? (
          <Alert>
            <FlaskConicalIcon aria-hidden />
            <AlertTitle>Mode Simulasi (demo)</AlertTitle>
            <AlertDescription>
              Saldo langsung bertambah tanpa pembayaran sungguhan — jalur cadangan untuk demo.
            </AlertDescription>
          </Alert>
        ) : (
          <Alert>
            <ShieldCheckIcon aria-hidden />
            <AlertTitle>Bayar lewat Midtrans Sandbox</AlertTitle>
            <AlertDescription>
              Kamu akan diarahkan ke halaman pembayaran Midtrans. Saldo bertambah setelah pembayaran
              dikonfirmasi Midtrans, bukan saat tombol ditekan.
            </AlertDescription>
          </Alert>
        )}

        {gatewayDown && (
          <Alert variant="destructive">
            <CircleAlertIcon aria-hidden />
            <AlertTitle>Midtrans sedang tidak dapat dihubungi</AlertTitle>
            <AlertDescription>
              {simulatedEnabled
                ? 'Coba lagi beberapa saat lagi, atau gunakan Top-up Simulasi Instan untuk demo.'
                : 'Coba lagi beberapa saat lagi.'}
            </AlertDescription>
            {simulatedEnabled && (
              <AlertAction>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setGatewayDown(false)
                    setMethod('simulated')
                  }}
                >
                  Pakai simulasi
                </Button>
              </AlertAction>
            )}
          </Alert>
        )}
        <FormAlert message={serverErrors.message} retryIn={serverErrors.retryIn} />

        <TextField
          control={form.control}
          name="amount"
          label="Nominal (Rp)"
          inputMode="numeric"
          autoComplete="off"
          placeholder="50.000"
          autoFocus
          description={`Rupiah utuh, ${formatRupiah(MIN_TOPUP_RUPIAH)} – ${formatRupiah(MAX_TOPUP_RUPIAH)}.`}
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Nominal cepat">
          {TOPUP_PRESETS.map((n) => (
            <Button
              key={n}
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                form.setValue('amount', thousands.format(n), { shouldValidate: true })
              }}
            >
              {formatRupiah(n)}
            </Button>
          ))}
        </div>

        <Button type="submit" disabled={busy || serverErrors.retryIn > 0}>
          {busy ? 'Memproses…' : simulated ? 'Top-up Simulasi Instan' : 'Lanjut ke pembayaran'}
        </Button>
      </FieldGroup>
    </form>
  )
}
