import { CircleAlertIcon, TimerIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

/** Error level form (bukan per field) atau hitung mundur rate limit. */
export function FormAlert({ message, retryIn }: { message?: string; retryIn: number }) {
  if (retryIn > 0) {
    return (
      <Alert variant="destructive">
        <TimerIcon aria-hidden />
        <AlertTitle>Terlalu banyak percobaan</AlertTitle>
        <AlertDescription>Coba lagi dalam {retryIn} detik.</AlertDescription>
      </Alert>
    )
  }
  if (message === undefined) return null
  return (
    <Alert variant="destructive">
      <CircleAlertIcon aria-hidden />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}
