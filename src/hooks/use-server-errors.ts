import { useCallback } from 'react'
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'

import { useCountdown } from '@/hooks/use-countdown'
import { ErrorCode, isApiError } from '@/lib/api-error'
import { errorMessage, validationIssue } from '@/lib/error-message'

/** Nama field backend (snake_case) → path field form. */
export type ServerFieldMap<T extends FieldValues> = Partial<Record<string, Path<T>>>

/** Rate limit tanpa Retry-After (seharusnya tidak terjadi) → tahan 60 dtk. */
const DEFAULT_RETRY_AFTER_S = 60

/**
 * Tempelkan error server ke form: error validasi / email duplikat → field terkait,
 * 429 → hitung mundur (tombol submit ditahan), sisanya → `errors.root.server`.
 */
export function useServerErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  fields: ServerFieldMap<T>,
) {
  const { secondsLeft, start } = useCountdown()

  const handle = useCallback(
    (err: unknown) => {
      if (isApiError(err, ErrorCode.RateLimited)) {
        form.clearErrors('root.server')
        start(err.retryAfter ?? DEFAULT_RETRY_AFTER_S)
        return
      }
      const issue = validationIssue(err)
      const target = issue
        ? fields[issue.field]
        : isApiError(err, ErrorCode.EmailAlreadyExists)
          ? fields.email
          : undefined
      const message = errorMessage(err)
      if (target !== undefined) {
        form.setError(target, { type: 'server', message }, { shouldFocus: true })
      } else {
        form.setError('root.server', { type: 'server', message })
      }
    },
    [form, fields, start],
  )

  return {
    handle,
    retryIn: secondsLeft,
    message: form.formState.errors.root?.server?.message,
  }
}
