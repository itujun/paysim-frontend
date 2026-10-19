import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheckIcon, SendIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import type { Path } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { CopyButton } from '@/components/copy-button'
import { FormAlert } from '@/components/form/form-alert'
import { TextField } from '@/components/form/text-field'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { transfer } from '@/features/wallet/api'
import { shortWalletId } from '@/features/wallet/format'
import { balanceQuery, walletKeys } from '@/features/wallet/queries'
import { transferSchema } from '@/features/wallet/schemas'
import type { TransferInput, TransferValues } from '@/features/wallet/schemas'
import type { TransferResult } from '@/features/wallet/types'
import { isFinalOutcome, useIdempotencyKey } from '@/hooks/use-idempotency-key'
import { useServerErrors } from '@/hooks/use-server-errors'
import type { ServerFieldMap } from '@/hooks/use-server-errors'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { errorMessage } from '@/lib/error-message'
import { formatIDR } from '@/lib/money'

const serverFields: ServerFieldMap<TransferInput> = {
  to_wallet_id: 'to_wallet_id',
  amount: 'amount',
}

/** Error aturan bisnis transfer → field yang harus diperbaiki user. */
const businessFields: Partial<Record<string, Path<TransferInput>>> = {
  [ErrorCode.RecipientNotFound]: 'to_wallet_id',
  [ErrorCode.SelfTransfer]: 'to_wallet_id',
  [ErrorCode.InsufficientBalance]: 'amount',
  [ErrorCode.BalanceLimitExceeded]: 'amount',
}

const SELF_TRANSFER_MESSAGE = 'Tidak bisa transfer ke wallet sendiri'

type Step =
  | { kind: 'edit' }
  | { kind: 'confirm'; values: TransferValues }
  | { kind: 'done'; result: TransferResult }

export function TransferForm() {
  const [step, setStep] = useState<Step>({ kind: 'edit' })
  const form = useForm<TransferInput, unknown, TransferValues>({
    resolver: zodResolver(transferSchema),
    defaultValues: { to_wallet_id: '', amount: '' },
  })
  const serverErrors = useServerErrors(form, serverFields)
  const idempotency = useIdempotencyKey()
  const queryClient = useQueryClient()
  const ownWalletId = useQuery(balanceQuery()).data?.wallet_id

  const send = useMutation({
    // Key sama selama payload sama: tombol "Kirim" setelah 409/429/503/jaringan putus tidak
    // mendebit dua kali.
    mutationFn: (values: TransferValues) => transfer(values, idempotency.keyFor(values)),
    onSuccess: ({ data, replayed }) => {
      idempotency.reset()
      void queryClient.invalidateQueries({ queryKey: walletKeys.all })
      // Replay = hasil request sebelumnya yang sudah sukses; ringkasan tetap ditampilkan.
      if (!replayed) toast.success(`Transfer ${formatIDR(data.amount)} berhasil`)
      setStep({ kind: 'done', result: data })
    },
    onError: (err) => {
      idempotency.settle(err)
      // Hasil final → kembali ke form untuk diperbaiki (aksi berikutnya memakai key baru).
      // Hasil belum pasti (409/429/5xx/jaringan) → tetap di konfirmasi: "Kirim" lagi = key sama.
      if (isFinalOutcome(err)) setStep({ kind: 'edit' })
      const field = isApiError(err) ? businessFields[err.code] : undefined
      if (field !== undefined) {
        form.setError(field, { type: 'server', message: errorMessage(err) }, { shouldFocus: true })
        return
      }
      serverErrors.handle(err)
    },
  })

  if (step.kind === 'done') {
    return (
      <TransferReceipt
        result={step.result}
        onAgain={() => {
          form.reset()
          send.reset()
          setStep({ kind: 'edit' })
        }}
      />
    )
  }

  const confirming = step.kind === 'confirm'

  return (
    <form
      noValidate
      onSubmit={(e) => {
        void form.handleSubmit((values) => {
          form.clearErrors('root.server')
          // Wallet sendiri ditolak tanpa request (backend tetap memeriksa: 422 SELF_TRANSFER).
          if (values.to_wallet_id === ownWalletId?.toLowerCase()) {
            form.setError('to_wallet_id', { type: 'self', message: SELF_TRANSFER_MESSAGE })
            return
          }
          setStep({ kind: 'confirm', values })
        })(e)
      }}
    >
      <FieldGroup>
        <FormAlert message={serverErrors.message} retryIn={serverErrors.retryIn} />
        {/* Isian dikunci selama konfirmasi: yang dikirim = yang dikonfirmasi. */}
        <fieldset disabled={confirming} className="contents">
          <TextField
            control={form.control}
            name="to_wallet_id"
            label="Nomor wallet tujuan"
            autoComplete="off"
            spellCheck={false}
            placeholder="01a15321-5808-7802-8ed7-207e694fcc7b"
            className="font-mono"
            autoFocus
            description="Salin dari dashboard penerima — seperti nomor rekening."
          />
          <TextField
            control={form.control}
            name="amount"
            label="Nominal (Rp)"
            inputMode="decimal"
            autoComplete="off"
            placeholder="25.000"
            description="Contoh: 25000, 25.000, atau 25.000,50 (koma untuk sen)."
          />
        </fieldset>

        {confirming ? (
          <Alert>
            <SendIcon aria-hidden />
            <AlertTitle>Konfirmasi transfer</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                Kirim{' '}
                <strong className="text-foreground tabular-nums">
                  {formatIDR(step.values.amount)}
                </strong>{' '}
                ke wallet{' '}
                <strong className="font-mono text-foreground" title={step.values.to_wallet_id}>
                  {shortWalletId(step.values.to_wallet_id)}
                </strong>
                ? Transfer tidak bisa dibatalkan.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={send.isPending}
                  onClick={() => {
                    setStep({ kind: 'edit' })
                  }}
                >
                  Ubah
                </Button>
                <Button
                  type="button"
                  disabled={send.isPending || serverErrors.retryIn > 0}
                  onClick={() => {
                    form.clearErrors('root.server')
                    send.mutate(step.values)
                  }}
                >
                  {send.isPending ? 'Mengirim…' : 'Kirim sekarang'}
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : (
          <Button type="submit">Lanjut</Button>
        )}
      </FieldGroup>
    </form>
  )
}

function TransferReceipt({ result, onAgain }: { result: TransferResult; onAgain: () => void }) {
  return (
    <div className="space-y-6">
      <Alert>
        <CircleCheckIcon aria-hidden />
        <AlertTitle>Transfer berhasil</AlertTitle>
        <AlertDescription>
          {formatIDR(result.amount)} terkirim ke wallet {shortWalletId(result.to_wallet_id)}.
        </AlertDescription>
      </Alert>
      <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-muted-foreground">Nominal</dt>
        <dd className="font-medium tabular-nums">{formatIDR(result.amount)}</dd>
        <dt className="text-muted-foreground">Wallet tujuan</dt>
        <dd className="font-mono break-all">{result.to_wallet_id}</dd>
        <dt className="text-muted-foreground">Saldo kamu sekarang</dt>
        <dd className="font-medium tabular-nums">{formatIDR(result.balance_after)}</dd>
        <dt className="text-muted-foreground">No. referensi</dt>
        <dd className="flex items-center gap-2">
          <code className="min-w-0 font-mono break-all">{result.reference_id}</code>
          <CopyButton
            value={result.reference_id}
            label="Salin nomor referensi"
            successMessage="Nomor referensi disalin"
          />
        </dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onAgain}>
          Transfer lagi
        </Button>
        <Button asChild variant="outline">
          <Link to="/user">Ke dashboard</Link>
        </Button>
      </div>
    </div>
  )
}
