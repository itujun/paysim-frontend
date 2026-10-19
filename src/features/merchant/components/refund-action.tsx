import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Undo2Icon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { FormAlert } from '@/components/form/form-alert'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { runeCount } from '@/features/auth/schemas'
import { refundPayment } from '@/features/merchant/api'
import { MAX_DESCRIPTION_LEN } from '@/features/merchant/schemas'
import { merchantKeys } from '@/features/merchant/queries'
import type { MerchantPayment, Refund, RefundFailureCode } from '@/features/merchant/types'
import { useCountdown } from '@/hooks/use-countdown'
import { useIdempotencyKey } from '@/hooks/use-idempotency-key'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { errorMessage } from '@/lib/error-message'
import { formatIDR } from '@/lib/money'

const failureMessage: Record<RefundFailureCode, string> = {
  insufficient_merchant_balance: 'Saldo merchant tidak cukup untuk mengembalikan dana.',
  wallet_balance_limit: 'Saldo wallet pembeli sudah di batas maksimum.',
}

function refundErrorMessage(err: unknown): string {
  if (isApiError(err, ErrorCode.PaymentAlreadyRefunded)) return 'Invoice ini sudah di-refund.'
  if (isApiError(err, ErrorCode.PaymentNotRefundable))
    return 'Hanya invoice yang sudah dibayar yang bisa di-refund.'
  return errorMessage(err)
}

/** Refund penuh satu invoice `paid`: konfirmasi (alasan opsional) → hasil sukses/gagal. */
export function RefundAction({ payment }: { payment: MerchantPayment }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [failed, setFailed] = useState<Refund | null>(null)
  const reasonId = useId()
  const idempotency = useIdempotencyKey()
  const rateLimit = useCountdown()
  const queryClient = useQueryClient()

  const refund = useMutation({
    mutationFn: (r: string) => refundPayment(payment.payment_id, r, idempotency.keyFor({ r })),
    onSuccess: ({ data, replayed }) => {
      idempotency.reset()
      // Saldo merchant & status invoice selalu dari server.
      void queryClient.invalidateQueries({ queryKey: merchantKeys.all })
      if (data.status === 'failed') {
        setFailed(data) // refund tercatat gagal: hasil, bukan error HTTP
        return
      }
      setOpen(false)
      if (!replayed) toast.success(`Refund ${formatIDR(data.amount)} berhasil`)
    },
    onError: (err) => {
      idempotency.settle(err)
      if (isApiError(err, ErrorCode.RateLimited)) rateLimit.start(err.retryAfter ?? 60)
      if (isApiError(err, ErrorCode.PaymentAlreadyRefunded)) {
        void queryClient.invalidateQueries({ queryKey: merchantKeys.payments() })
      }
    },
  })

  if (payment.status !== 'paid') return null
  if (!open) {
    return (
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(true)
          }}
        >
          <Undo2Icon aria-hidden />
          Refund
        </Button>
      </div>
    )
  }

  const tooLong = runeCount(reason.trim()) > MAX_DESCRIPTION_LEN
  return (
    <Alert>
      <Undo2Icon aria-hidden />
      <AlertTitle>Refund {formatIDR(payment.amount)}?</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>Dana dikembalikan penuh ke wallet pembeli dan tidak bisa dibatalkan.</p>
        <div className="space-y-1">
          <label htmlFor={reasonId} className="text-sm font-medium text-foreground">
            Alasan (opsional)
          </label>
          <Input
            id={reasonId}
            value={reason}
            maxLength={MAX_DESCRIPTION_LEN * 2}
            aria-invalid={tooLong}
            onChange={(e) => {
              setReason(e.target.value)
            }}
          />
          {tooLong && (
            <p className="text-sm text-destructive">
              Alasan maksimal {MAX_DESCRIPTION_LEN} karakter
            </p>
          )}
        </div>
        {failed?.failure_code != null && (
          <p role="status" className="text-sm text-destructive">
            Refund gagal: {failureMessage[failed.failure_code]}
          </p>
        )}
        <FormAlert
          message={
            refund.error && !isApiError(refund.error, ErrorCode.RateLimited)
              ? refundErrorMessage(refund.error)
              : undefined
          }
          retryIn={rateLimit.secondsLeft}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={refund.isPending}
            onClick={() => {
              setOpen(false)
              setFailed(null)
              refund.reset()
            }}
          >
            Batal
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={refund.isPending || tooLong || rateLimit.secondsLeft > 0}
            onClick={() => {
              setFailed(null)
              refund.mutate(reason.trim())
            }}
          >
            {refund.isPending ? 'Memproses…' : `Refund ${formatIDR(payment.amount)}`}
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  )
}
