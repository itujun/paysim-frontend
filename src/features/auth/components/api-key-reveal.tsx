import { KeyRoundIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { SecretValue } from '@/components/secret-value'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import type { MerchantRegistration } from '@/features/auth/api'

/**
 * API key (server menyimpan hash-nya) dan webhook secret (tersimpan terenkripsi) hanya ada di
 * respons register — tidak bisa ditampilkan ulang (secret bisa di-rotate di dashboard). User wajib menyatakan sudah menyimpan sebelum lanjut; menutup/me-reload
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
        <AlertTitle>Simpan API key & webhook secret sekarang</AlertTitle>
        <AlertDescription>
          Keduanya untuk <strong>{registration.merchant.business_name}</strong> dan hanya
          ditampilkan sekali. Gunakan hanya di server (backend) kamu — jangan taruh di kode frontend
          atau aplikasi mobile.
        </AlertDescription>
      </Alert>

      <SecretValue label="API key" value={registration.api_key} />
      <SecretValue label="Webhook secret" value={registration.webhook_secret} />
      <p className="text-xs text-muted-foreground">
        Webhook secret dipakai server kamu untuk memverifikasi header <code>PaySim-Signature</code>.
        Bisa dibuat ulang di dashboard bila bocor.
      </p>

      <Field orientation="horizontal">
        <Checkbox
          id={checkboxId}
          checked={saved}
          onCheckedChange={(v) => {
            setSaved(v === true)
          }}
        />
        <FieldLabel htmlFor={checkboxId} className="font-normal">
          Saya sudah menyimpan API key dan webhook secret di tempat aman
        </FieldLabel>
      </Field>

      <Button disabled={!saved || continuing} onClick={onContinue}>
        {continuing ? 'Masuk…' : 'Lanjut ke dashboard'}
      </Button>
    </FieldGroup>
  )
}
