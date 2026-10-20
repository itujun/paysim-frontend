import { useId } from 'react'

import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { isInvalidRange } from '@/lib/datetime'

/** Rentang hari lokal (`YYYY-MM-DD`). `invalid` = awal setelah akhir (pesan ditampilkan di sini). */
export function DateRangeFields({
  from,
  to,
  onChange,
}: {
  from: string
  to: string
  onChange: (patch: { from?: string; to?: string }) => void
}) {
  const fromId = useId()
  const toId = useId()
  const invalid = isInvalidRange(from, to)

  return (
    <>
      <Field className="w-auto" data-invalid={invalid}>
        <FieldLabel htmlFor={fromId}>Dari tanggal</FieldLabel>
        <Input
          id={fromId}
          type="date"
          value={from}
          aria-invalid={invalid}
          onChange={(e) => {
            onChange({ from: e.target.value })
          }}
        />
      </Field>
      <Field className="w-auto" data-invalid={invalid}>
        <FieldLabel htmlFor={toId}>Sampai tanggal</FieldLabel>
        <Input
          id={toId}
          type="date"
          value={to}
          aria-invalid={invalid}
          onChange={(e) => {
            onChange({ to: e.target.value })
          }}
        />
      </Field>
    </>
  )
}

export function InvalidRangeMessage() {
  return <FieldError>Tanggal awal tidak boleh setelah tanggal akhir.</FieldError>
}
