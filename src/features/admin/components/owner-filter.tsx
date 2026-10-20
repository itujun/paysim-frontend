import { XIcon } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { shortWalletId } from '@/features/wallet/format'

/** Chip filter pemilik aktif (wallet / merchant) dengan tombol hapus. */
export function OwnerFilterChip({
  kind,
  id,
  onClear,
}: {
  kind: 'wallet' | 'merchant'
  id: string
  onClear: () => void
}) {
  return (
    <Badge variant="secondary" className="gap-1 py-1 pr-1">
      {kind === 'wallet' ? 'Wallet' : 'Merchant'}{' '}
      <span className="font-mono" title={id}>
        {shortWalletId(id)}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-5"
        aria-label={`Hapus filter ${kind}`}
        onClick={onClear}
      >
        <XIcon className="size-3" />
      </Button>
    </Badge>
  )
}
