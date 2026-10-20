import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { CopyButton } from '@/components/copy-button'
import { FormAlert } from '@/components/form/form-alert'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { updateCallbackUrl } from '@/features/merchant/api'
import { merchantKeys } from '@/features/merchant/queries'
import { callbackUrlFormSchema } from '@/features/merchant/schemas'
import type { CallbackUrlValues } from '@/features/merchant/schemas'
import { useServerErrors } from '@/hooks/use-server-errors'

const serverFields = { callback_url: 'callbackUrl' } as const

/** Callback URL default: lihat/salin, atau ubah (berlaku untuk invoice baru). */
export function CallbackUrlSection({ current }: { current: string }) {
  const [editing, setEditing] = useState(false)
  const queryClient = useQueryClient()
  const form = useForm<CallbackUrlValues>({
    resolver: zodResolver(callbackUrlFormSchema),
    defaultValues: { callbackUrl: current },
  })
  const serverErrors = useServerErrors(form, serverFields)
  const save = useMutation({
    mutationFn: (v: CallbackUrlValues) => updateCallbackUrl(v.callbackUrl),
    onSuccess: () => {
      setEditing(false)
      toast.success('Callback URL diperbarui')
      void queryClient.invalidateQueries({ queryKey: merchantKeys.profile() })
    },
    onError: serverErrors.handle,
  })

  if (!editing) {
    return (
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Callback URL (webhook)</p>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 rounded-md border bg-muted px-3 py-2 font-mono text-xs break-all">
            {current}
          </code>
          <CopyButton
            value={current}
            label="Salin callback URL"
            successMessage="Callback URL disalin"
          />
          <Button
            size="icon"
            variant="ghost"
            aria-label="Ubah callback URL"
            onClick={() => {
              form.reset({ callbackUrl: current })
              setEditing(true)
            }}
          >
            <PencilIcon aria-hidden />
          </Button>
        </div>
      </div>
    )
  }
  return (
    <form
      noValidate
      className="space-y-2"
      onSubmit={(e) => {
        void form.handleSubmit((v) => {
          save.mutate(v)
        })(e)
      }}
    >
      <TextField
        control={form.control}
        name="callbackUrl"
        label="Callback URL (webhook)"
        type="url"
        inputMode="url"
        autoComplete="url"
        description="Berlaku untuk invoice baru. Invoice yang sudah dibuat tetap memakai URL lamanya."
      />
      <FormAlert message={serverErrors.message} retryIn={serverErrors.retryIn} />
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={save.isPending}
          onClick={() => {
            setEditing(false)
          }}
        >
          Batal
        </Button>
        <Button type="submit" size="sm" disabled={save.isPending || serverErrors.retryIn > 0}>
          {save.isPending ? 'Menyimpan…' : 'Simpan'}
        </Button>
      </div>
    </form>
  )
}
