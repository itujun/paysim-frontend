import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'

import { FormAlert } from '@/components/form/form-alert'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { login } from '@/features/auth/api'
import { loginSchema } from '@/features/auth/schemas'
import type { LoginValues } from '@/features/auth/schemas'
import { useServerErrors } from '@/hooks/use-server-errors'
import type { ServerFieldMap } from '@/hooks/use-server-errors'

// Error login sengaja tidak dipetakan ke field: "email atau password salah" berlaku untuk keduanya.
const serverFields: ServerFieldMap<LoginValues> = {}

export function LoginForm({ defaultEmail = '' }: { defaultEmail?: string }) {
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: defaultEmail, password: '' },
  })
  const serverErrors = useServerErrors(form, serverFields)
  const mutation = useMutation({
    mutationFn: login,
    onError: (err) => {
      serverErrors.handle(err)
      form.resetField('password')
    },
  })
  const busy = mutation.isPending || mutation.isSuccess

  return (
    <form
      noValidate
      onSubmit={(e) => {
        void form.handleSubmit((values) => {
          mutation.mutate(values)
        })(e)
      }}
    >
      <FieldGroup>
        <FormAlert message={serverErrors.message} retryIn={serverErrors.retryIn} />
        <TextField
          control={form.control}
          name="email"
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoFocus={defaultEmail === ''}
        />
        <TextField
          control={form.control}
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          autoFocus={defaultEmail !== ''}
        />
        <Button type="submit" disabled={busy || serverErrors.retryIn > 0}>
          {busy ? 'Memproses…' : 'Masuk'}
        </Button>
      </FieldGroup>
    </form>
  )
}
