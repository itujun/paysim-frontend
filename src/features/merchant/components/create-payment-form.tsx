import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { FormAlert } from '@/components/form/form-alert'
import { TextField } from '@/components/form/text-field'
import { SecretValue } from '@/components/secret-value'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { createPayment } from '@/features/merchant/api'
import { merchantKeys } from '@/features/merchant/queries'
import { createPaymentSchema, DEFAULT_EXPIRY, EXPIRY_OPTIONS } from '@/features/merchant/schemas'
import type { CreatePaymentInput, CreatePaymentValues } from '@/features/merchant/schemas'
import type { CreatedPayment } from '@/features/merchant/types'
import { useIdempotencyKey } from '@/hooks/use-idempotency-key'
import { useServerErrors } from '@/hooks/use-server-errors'
import type { ServerFieldMap } from '@/hooks/use-server-errors'
import { formatDateTime } from '@/lib/datetime'
import { formatIDR } from '@/lib/money'

const serverFields: ServerFieldMap<CreatePaymentInput> = {
  amount: 'amount',
  description: 'description',
  callback_url: 'callbackUrl',
  expires_in: 'expiresIn',
}

const emptyForm: CreatePaymentInput = {
  amount: '',
  description: '',
  callbackUrl: '',
  expiresIn: DEFAULT_EXPIRY,
}

/** Buat payment request dari dashboard; tautan bayar ditampilkan untuk dibagikan ke pelanggan. */
export function CreatePaymentCard() {
  const [created, setCreated] = useState<CreatedPayment | null>(null)
  const form = useForm<CreatePaymentInput, unknown, CreatePaymentValues>({
    resolver: zodResolver(createPaymentSchema),
    defaultValues: emptyForm,
  })
  const serverErrors = useServerErrors(form, serverFields)
  const idempotency = useIdempotencyKey()
  const queryClient = useQueryClient()

  const create = useMutation({
    // Key sama selama isian sama: retry setelah 409/429/503/jaringan tidak membuat invoice ganda.
    mutationFn: (v: CreatePaymentValues) => createPayment(v, idempotency.keyFor(v)),
    onSuccess: ({ data, replayed }) => {
      idempotency.reset()
      setCreated(data)
      form.reset(emptyForm)
      void queryClient.invalidateQueries({ queryKey: merchantKeys.payments() })
      if (!replayed) toast.success(`Invoice ${formatIDR(data.amount)} dibuat`)
    },
    onError: (err) => {
      idempotency.settle(err)
      serverErrors.handle(err)
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Buat payment request</CardTitle>
        <CardDescription>Bagikan tautan bayarnya ke pelanggan.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {created !== null && (
          <Alert>
            <CircleCheckIcon aria-hidden />
            <AlertTitle>Invoice {formatIDR(created.amount)} dibuat</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>Berlaku hingga {formatDateTime(created.expires_at)}.</p>
              {created.checkout_url !== null ? (
                <SecretValue label="Tautan bayar" value={created.checkout_url} />
              ) : (
                <p>ID invoice: {created.payment_id}</p>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCreated(null)
                }}
              >
                Tutup
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <form
          noValidate
          onSubmit={(e) => {
            void form.handleSubmit((v) => {
              create.mutate(v)
            })(e)
          }}
        >
          <FieldGroup>
            <FormAlert message={serverErrors.message} retryIn={serverErrors.retryIn} />
            <TextField
              control={form.control}
              name="amount"
              label="Nominal (Rp)"
              inputMode="decimal"
              autoComplete="off"
              placeholder="25.000"
              description="Contoh: 25000, 25.000, atau 25.000,50 (koma untuk sen)."
            />
            <TextField
              control={form.control}
              name="description"
              label="Deskripsi (opsional)"
              autoComplete="off"
              placeholder="Order #42"
            />
            <Controller
              control={form.control}
              name="expiresIn"
              render={({ field }) => (
                <Field>
                  <FieldLabel id="expires-label">Berlaku selama</FieldLabel>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    aria-labelledby="expires-label"
                    className="flex w-full flex-wrap"
                    value={field.value}
                    onValueChange={(v) => {
                      if (v !== '') field.onChange(v)
                    }}
                  >
                    {EXPIRY_OPTIONS.map((o) => (
                      <ToggleGroupItem key={o.value} value={o.value} className="flex-1">
                        {o.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>
              )}
            />
            <TextField
              control={form.control}
              name="callbackUrl"
              label="Callback URL khusus (opsional)"
              inputMode="url"
              autoComplete="off"
              placeholder="Kosongkan untuk memakai callback default"
            />
            <Button type="submit" disabled={create.isPending || serverErrors.retryIn > 0}>
              {create.isPending ? 'Membuat…' : 'Buat invoice'}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
