import { CheckIcon, CopyIcon, KeyRoundIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'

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
  const [copied, setCopied] = useState(false)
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

  async function copy() {
    try {
      await navigator.clipboard.writeText(registration.api_key)
      setCopied(true)
      toast.success('API key disalin')
    } catch {
      toast.error('Gagal menyalin, salin manual dari kotak di atas.')
    }
  }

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
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Salin API key"
          onClick={() => {
            void copy()
          }}
        >
          {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
        </Button>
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
