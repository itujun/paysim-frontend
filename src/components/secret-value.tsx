import { CopyButton } from '@/components/copy-button'

/** Nilai rahasia sekali-tampil (API key, webhook secret) + tombol salin. */
export function SecretValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-center gap-2">
        <code
          aria-label={label}
          className="min-w-0 flex-1 rounded-md border bg-muted px-3 py-2 font-mono text-sm break-all select-all"
        >
          {value}
        </code>
        <CopyButton value={value} label={`Salin ${label}`} successMessage={`${label} disalin`} />
      </div>
    </div>
  )
}
