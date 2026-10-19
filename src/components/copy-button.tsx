import { CheckIcon, CopyIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'

/** Tombol salin ke clipboard; ikon centang sebentar setelah berhasil. */
export function CopyButton({
  value,
  label,
  successMessage = 'Disalin',
}: {
  value: string
  /** Label aksesibel, mis. "Salin nomor wallet". */
  label: string
  successMessage?: string
}) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => {
      setCopied(false)
    }, 2000)
    return () => {
      clearTimeout(id)
    }
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success(successMessage)
    } catch {
      toast.error('Gagal menyalin, salin secara manual.')
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={label}
      onClick={() => {
        void copy()
      }}
    >
      {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
    </Button>
  )
}
