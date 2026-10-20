import { useMutation } from '@tanstack/react-query'
import { KeyRoundIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { FormAlert } from '@/components/form/form-alert'
import { SecretValue } from '@/components/secret-value'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useCountdown } from '@/hooks/use-countdown'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { errorMessage } from '@/lib/error-message'

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

type Step = { kind: 'idle' } | { kind: 'confirm' } | { kind: 'shown'; value: string }

interface RotateCredentialProps {
  /** Judul & label nilai, mis. "API key" / "Webhook secret". */
  label: string
  /** Kata benda di dalam kalimat (default = label), mis. "secret". */
  noun?: string
  /** Isi di samping judul (badge status). */
  status?: ReactNode
  /** Ditampilkan saat tidak sedang memperlihatkan nilai baru (mis. peringatan belum ada secret). */
  notice?: ReactNode
  buttonLabel: string
  /** Akibat rotasi, ditampilkan di konfirmasi. */
  consequence: ReactNode
  rotate: () => Promise<string>
  onRotated?: () => void
}

/**
 * Rotasi kredensial sekali-tampil (server hanya menyimpan hash/ciphertext): konfirmasi dulu
 * (kredensial lama langsung mati) → nilai baru tampil SEKALI → "Sudah saya simpan".
 */
export function RotateCredential({
  label,
  noun = label,
  status,
  notice,
  buttonLabel,
  consequence,
  rotate,
  onRotated,
}: RotateCredentialProps) {
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const rateLimit = useCountdown()
  const mutation = useMutation({
    mutationFn: rotate,
    onSuccess: (value) => {
      setStep({ kind: 'shown', value })
      onRotated?.()
    },
    onError: (err) => {
      if (isApiError(err, ErrorCode.RateLimited)) rateLimit.start(err.retryAfter ?? 60)
    },
  })

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{label}</p>
        {status}
      </div>
      {step.kind !== 'shown' && notice}

      {step.kind === 'shown' ? (
        <Alert>
          <KeyRoundIcon aria-hidden />
          <AlertTitle>{capitalize(noun)} baru — simpan sekarang</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>Hanya ditampilkan sekali. {capitalize(noun)} lama sudah tidak berlaku.</p>
            <SecretValue label={label} value={step.value} />
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setStep({ kind: 'idle' })
              }}
            >
              Sudah saya simpan
            </Button>
          </AlertDescription>
        </Alert>
      ) : step.kind === 'confirm' ? (
        <Alert>
          <RefreshCwIcon aria-hidden />
          <AlertTitle>Buat {noun} baru?</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{consequence}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => {
                  setStep({ kind: 'idle' })
                }}
              >
                Batal
              </Button>
              <Button
                size="sm"
                disabled={mutation.isPending || rateLimit.secondsLeft > 0}
                onClick={() => {
                  mutation.mutate()
                }}
              >
                {mutation.isPending ? 'Membuat…' : `Ya, buat ${noun} baru`}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            mutation.reset()
            setStep({ kind: 'confirm' })
          }}
        >
          <RefreshCwIcon aria-hidden />
          {buttonLabel}
        </Button>
      )}
      <FormAlert
        message={
          mutation.error && !isApiError(mutation.error, ErrorCode.RateLimited)
            ? errorMessage(mutation.error)
            : undefined
        }
        retryIn={rateLimit.secondsLeft}
      />
    </div>
  )
}
