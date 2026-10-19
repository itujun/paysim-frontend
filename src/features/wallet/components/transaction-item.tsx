import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { shortWalletId } from '@/features/wallet/format'
import type { WalletTransaction } from '@/features/wallet/types'
import { formatDateTime } from '@/lib/datetime'
import { formatIDR, formatSignedIDR } from '@/lib/money'
import { cn } from '@/lib/utils'

function describe(tx: WalletTransaction): string {
  const cp = tx.counterparty_wallet_id
  switch (tx.type) {
    case 'topup':
      return 'Top-up via Midtrans'
    case 'topup_simulated':
      return 'Top-up'
    case 'transfer_in':
      return cp ? `Transfer dari ${shortWalletId(cp)}` : 'Transfer masuk'
    case 'transfer_out':
      return cp ? `Transfer ke ${shortWalletId(cp)}` : 'Transfer keluar'
    case 'payment_out':
      return 'Pembayaran ke merchant'
    case 'refund_in':
      return 'Refund dari merchant'
  }
}

export function TransactionItem({ tx }: { tx: WalletTransaction }) {
  const credit = tx.direction === 'credit'
  const Icon = credit ? ArrowDownLeftIcon : ArrowUpRightIcon

  return (
    <li className="flex items-center gap-3 py-3">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full',
          credit
            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
            : 'bg-muted text-foreground',
        )}
        aria-hidden
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <span title={tx.counterparty_wallet_id ?? undefined}>{describe(tx)}</span>
          {tx.type === 'topup_simulated' && <Badge variant="outline">Simulasi</Badge>}
        </p>
        <p className="text-xs text-muted-foreground">
          <time dateTime={tx.created_at}>{formatDateTime(tx.created_at)}</time>
        </p>
      </div>
      <div className="text-right">
        <p
          className={cn(
            'text-sm font-semibold tabular-nums',
            credit && 'text-emerald-700 dark:text-emerald-400',
          )}
        >
          {formatSignedIDR(tx.amount, tx.direction)}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          Saldo {formatIDR(tx.balance_after)}
        </p>
      </div>
    </li>
  )
}
