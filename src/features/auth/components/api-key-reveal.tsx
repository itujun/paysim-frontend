import { KeyRoundIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { CopyButton } from '@/components/copy-button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import type { MerchantRegistration } from '@/features/auth/api'

/**
 * API key merchant hanya ada di respons register (server menyimpan hash-nya) — tidak bisa
 * ditampilkan ulang. User wajib menyatakan sudah menyimpan sebelum lanjut; menutup/me-reload
 * tab selama layar ini terbuka meminta konfirmasi browser.
 */
export function ApiKeyReveal({
  registration,
  continuing,
  onContinue,
}: {
  registration: MerchantRegistration
  continuing: boolean
  onContinue: () => void
}) {
  const [saved, setSaved] = useState(false)
  const checkboxId = useId()

  useEffect(() => {
    if (saved) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
    }
  }, [saved])

  return (
    <FieldGroup>
      <Alert>
        <KeyRoundIcon aria-hidden />
        <AlertTitle>Simpan API key sekarang</AlertTitle>
        <AlertDescription>
          API key untuk <strong>{registration.merchant.business_name}</strong> hanya ditampilkan
          sekali. Gunakan hanya di server (backend) kamu — jangan taruh di kode frontend atau
          aplikasi mobile.
        </AlertDescription>
      </Alert>

      <div className="flex items-center gap-2">
        <code
          aria-label="API key"
          className="min-w-0 flex-1 rounded-md border bg-muted px-3 py-2 font-mono text-sm break-all select-all"
        >
          {registration.api_key}
        </code>
        <CopyButton
          value={registration.api_key}
          label="Salin API key"
          successMessage="API key disalin"
        />
      </div>

      <Field orientation="horizontal">
        <Checkbox
          id={checkboxId}
          checked={saved}
          onCheckedChange={(v) => {
            setSaved(v === true)
          }}
        />
        <FieldLabel htmlFor={checkboxId} className="font-normal">
          Saya sudah menyimpan API key ini di tempat aman
        </FieldLabel>
      </Field>

      <Button disabled={!saved || continuing} onClick={onContinue}>
        {continuing ? 'Masuk…' : 'Lanjut ke dashboard'}
      </Button>
    </FieldGroup>
  )
}
