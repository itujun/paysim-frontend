import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  ClockAlertIcon,
  FileQuestionIcon,
  StoreIcon,
  Undo2Icon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { CopyButton } from '@/components/copy-button'
import { FormAlert } from '@/components/form/form-alert'
import { QueryError } from '@/components/query-error'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { payInvoice } from '@/features/payment/api'
import { checkoutQuery, paymentKeys } from '@/features/payment/queries'
import type { CheckoutResult, CheckoutView } from '@/features/payment/types'
import { balanceQuery, walletKeys } from '@/features/wallet/queries'
import { useCountdown } from '@/hooks/use-countdown'
import { useIdempotencyKey } from '@/hooks/use-idempotency-key'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { formatDateTime } from '@/lib/datetime'
import { errorMessage } from '@/lib/error-message'
import { formatIDR, toCents } from '@/lib/money'

/** Kode error checkout yang berarti status invoice berubah → ambil ulang tampilan dari server. */
const staleInvoiceCodes: readonly string[] = [
  ErrorCode.PaymentAlreadyPaid,
  ErrorCode.PaymentExpired,
]

/** Halaman bayar invoice merchant dengan saldo wallet (tujuan `checkout_url`). */
export function CheckoutCard({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useQuery(checkoutQuery(id))
  const balance = useQuery(balanceQuery())
  const queryClient = useQueryClient()
  const idempotency = useIdempotencyKey()
  const rateLimit = useCountdown()
  const [failure, setFailure] = useState<unknown>(null)
  const [receipt, setReceipt] = useState<CheckoutResult | null>(null)

  const pay = useMutation({
    // Satu aksi = satu key; retry setelah 409/429/5xx/jaringan memakai key yang sama.
    mutationFn: () => payInvoice(id, idempotency.keyFor({ id })),
    onSuccess: ({ data: result, replayed }) => {
      idempotency.reset()
      setReceipt(result)
      // Saldo & riwayat & status invoice selalu dari server (tanpa optimistic update).
      void queryClient.invalidateQueries({ queryKey: walletKeys.all })
      void queryClient.invalidateQueries({ queryKey: paymentKeys.checkout(id) })
      if (!replayed) toast.success(`Pembayaran ${formatIDR(result.amount)} berhasil`)
    },
    onError: (err) => {
      idempotency.settle(err)
      if (isApiError(err, ErrorCode.RateLimited)) {
        rateLimit.start(err.retryAfter ?? 60)
        return
      }
      setFailure(err)
      if (isApiError(err) && staleInvoiceCodes.includes(err.code)) void refetch()
      if (isApiError(err, ErrorCode.InsufficientBalance)) void balance.refetch()
    },
  })

  if (error) {
    // 404 = invoice tidak ada; 400 = id tidak valid (sudah disaring halaman, pertahanan kedua).
    if (isApiError(error, ErrorCode.PaymentNotFound) || isApiError(error, ErrorCode.Validation)) {
      return <CheckoutNotFound />
    }
    return (
      <QueryError
        title="Invoice gagal dimuat"
        error={error}
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }
  if (isPending) return <CheckoutSkeleton />
  if (receipt !== null) return <PaymentReceipt view={data} result={receipt} />

  const insufficient =
    data.status === 'pending' &&
    balance.data !== undefined &&
    toCents(balance.data.balance) < toCents(data.amount)
  const canPay = data.status === 'pending' && !insufficient

  return (
    <Card>
      <CardHeader>
        <CardDescription className="flex items-center gap-1.5">
          <StoreIcon className="size-4" aria-hidden />
          Pembayaran ke <span className="font-medium text-foreground">{data.merchant_name}</span>
        </CardDescription>
        <CardTitle>
          <p className="font-heading text-3xl font-semibold tabular-nums">
            {formatIDR(data.amount)}
          </p>
        </CardTitle>
        {data.description !== null && <CardDescription>{data.description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">
        <InvoiceStatus view={data} />
        {data.status === 'pending' && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
            <Row label="Berlaku hingga">
              <time dateTime={data.expires_at}>{formatDateTime(data.expires_at)}</time>
            </Row>
            <Row label="Saldo kamu">
              {balance.data === undefined ? (
                <Skeleton className="h-5 w-28" />
              ) : (
                <span className="tabular-nums">{formatIDR(balance.data.balance)}</span>
              )}
            </Row>
          </dl>
        )}
        {insufficient && (
          <Alert variant="destructive">
            <CircleAlertIcon aria-hidden />
            <AlertTitle>Saldo tidak cukup</AlertTitle>
            <AlertDescription>Isi saldo dulu, lalu kembali ke halaman ini.</AlertDescription>
            <AlertAction>
              <Button asChild size="sm" variant="outline">
                <Link to="/user/topup">Top-up</Link>
              </Button>
            </AlertAction>
          </Alert>
        )}
        {failure !== null && !isApiError(failure, ErrorCode.InsufficientBalance) && (
          <FormAlert message={checkoutErrorMessage(failure)} retryIn={0} />
        )}
        <FormAlert retryIn={rateLimit.secondsLeft} />
      </CardContent>
      {data.status === 'pending' && (
        <CardFooter>
          <Button
            className="w-full"
            size="lg"
            disabled={!canPay || pay.isPending || rateLimit.secondsLeft > 0}
            onClick={() => {
              setFailure(null)
              pay.mutate()
            }}
          >
            {pay.isPending ? 'Memproses…' : `Bayar ${formatIDR(data.amount)}`}
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}

function checkoutErrorMessage(err: unknown): string {
  if (isApiError(err, ErrorCode.MerchantInactive)) {
    return 'Merchant sedang tidak dapat menerima pembayaran.'
  }
  if (isApiError(err, ErrorCode.PaymentAlreadyPaid)) return 'Invoice ini sudah dibayar.'
  if (isApiError(err, ErrorCode.PaymentExpired)) return 'Invoice ini sudah kedaluwarsa.'
  return errorMessage(err)
}

/** Status invoice selain "siap dibayar": sudah kamu bayar, dibayar orang lain, kedaluwarsa, refund. */
function InvoiceStatus({ view }: { view: CheckoutView }) {
  switch (view.status) {
    case 'pending':
      return null
    case 'paid':
      return view.paid_by_me ? (
        <Alert>
          <CircleCheckIcon aria-hidden />
          <AlertTitle>Sudah kamu bayar</AlertTitle>
          <AlertDescription>
            {view.paid_at !== null && <>Dibayar {formatDateTime(view.paid_at)}. </>}
            Tidak ada yang perlu dilakukan lagi.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <CircleCheckIcon aria-hidden />
          <AlertTitle>Invoice sudah dibayar</AlertTitle>
          <AlertDescription>
            Invoice ini sudah dilunasi dan tidak bisa dibayar lagi.
          </AlertDescription>
        </Alert>
      )
    case 'expired':
      return (
        <Alert>
          <ClockAlertIcon aria-hidden />
          <AlertTitle>Invoice kedaluwarsa</AlertTitle>
          <AlertDescription>
            Batas bayar {formatDateTime(view.expires_at)} sudah lewat. Minta invoice baru ke
            merchant.
          </AlertDescription>
        </Alert>
      )
    case 'refunded':
      return (
        <Alert>
          <Undo2Icon aria-hidden />
          <AlertTitle>Pembayaran sudah di-refund</AlertTitle>
          <AlertDescription>Dana invoice ini sudah dikembalikan oleh merchant.</AlertDescription>
        </Alert>
      )
  }
}

function PaymentReceipt({ view, result }: { view: CheckoutView; result: CheckoutResult }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl text-emerald-700 dark:text-emerald-400">
          <CircleCheckIcon className="size-6" aria-hidden />
          Pembayaran berhasil
        </CardTitle>
        <CardDescription>
          {formatIDR(result.amount)} dibayarkan ke {view.merchant_name}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-sm">
          <Row label="Nominal">
            <span className="font-medium tabular-nums">{formatIDR(result.amount)}</span>
          </Row>
          <Row label="Waktu">
            <time dateTime={result.paid_at}>{formatDateTime(result.paid_at)}</time>
          </Row>
          <Row label="Saldo kamu sekarang">
            <span className="font-medium tabular-nums">{formatIDR(result.balance_after)}</span>
          </Row>
          <Row label="No. referensi">
            <span className="flex items-center gap-1">
              <code className="min-w-0 font-mono text-xs break-all">{result.reference_id}</code>
              <CopyButton
                value={result.reference_id}
                label="Salin nomor referensi"
                successMessage="Nomor referensi disalin"
              />
            </span>
          </Row>
        </dl>
      </CardContent>
      <CardFooter>
        <Button asChild>
          <Link to="/user">Ke dashboard</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

export function CheckoutNotFound() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestionIcon />
        </EmptyMedia>
        <EmptyTitle>Invoice tidak ditemukan</EmptyTitle>
        <EmptyDescription>Periksa kembali tautan pembayaran dari merchant.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link to="/user">Ke dashboard</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}

function CheckoutSkeleton() {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-9 w-56" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-16 w-full" />
      </CardContent>
    </Card>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}
