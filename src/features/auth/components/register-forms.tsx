import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import type { Control, FieldValues, Path } from 'react-hook-form'

import { FormAlert } from '@/components/form/form-alert'
import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { registerMerchant, registerUser } from '@/features/auth/api'
import type { MerchantRegistration } from '@/features/auth/api'
import {
  MAX_PASSWORD_LEN,
  MIN_PASSWORD_LEN,
  registerMerchantSchema,
  registerUserSchema,
} from '@/features/auth/schemas'
import type { RegisterMerchantValues, RegisterUserValues } from '@/features/auth/schemas'
import { useServerErrors } from '@/hooks/use-server-errors'
import type { ServerFieldMap } from '@/hooks/use-server-errors'

export interface Credentials {
  email: string
  password: string
}

interface AccountValues extends FieldValues {
  email: string
  password: string
  confirmPassword: string
}

/** Email + password + konfirmasi — dipakai form user & merchant. */
function AccountFields<T extends AccountValues>({ control }: { control: Control<T> }) {
  return (
    <>
      <TextField
        control={control}
        name={'email' as Path<T>}
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
      />
      <TextField
        control={control}
        name={'password' as Path<T>}
        label="Password"
        type="password"
        autoComplete="new-password"
        description={`${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter, berisi huruf dan angka.`}
      />
      <TextField
        control={control}
        name={'confirmPassword' as Path<T>}
        label="Konfirmasi password"
        type="password"
        autoComplete="new-password"
      />
    </>
  )
}

const userFields: ServerFieldMap<RegisterUserValues> = { email: 'email', password: 'password' }

/** Register akun pengguna (wallet). Sukses → `onRegistered` (halaman yang melanjutkan login). */
export function RegisterUserForm({
  onRegistered,
}: {
  onRegistered: (credentials: Credentials) => void
}) {
  const form = useForm({
    resolver: zodResolver(registerUserSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  })
  const serverErrors = useServerErrors(form, userFields)
  const mutation = useMutation({
    mutationFn: registerUser,
    onSuccess: (_user, values) => {
      onRegistered({ email: values.email, password: values.password })
    },
    onError: serverErrors.handle,
  })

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
        <AccountFields control={form.control} />
        <Button type="submit" disabled={mutation.isPending || serverErrors.retryIn > 0}>
          {mutation.isPending ? 'Memproses…' : 'Daftar'}
        </Button>
      </FieldGroup>
    </form>
  )
}

const merchantFields: ServerFieldMap<RegisterMerchantValues> = {
  email: 'email',
  password: 'password',
  business_name: 'businessName',
  callback_url: 'callbackUrl',
}

/** Register merchant. Sukses → `onRegistered` dengan API key (tampil sekali) + kredensial. */
export function RegisterMerchantForm({
  onRegistered,
}: {
  onRegistered: (registration: MerchantRegistration, credentials: Credentials) => void
}) {
  const form = useForm({
    resolver: zodResolver(registerMerchantSchema),
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
      businessName: '',
      callbackUrl: '',
    },
  })
  const serverErrors = useServerErrors(form, merchantFields)
  const mutation = useMutation({
    mutationFn: registerMerchant,
    onSuccess: (registration, values) => {
      onRegistered(registration, { email: values.email, password: values.password })
    },
    onError: serverErrors.handle,
  })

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
          name="businessName"
          label="Nama bisnis"
          autoComplete="organization"
        />
        <TextField
          control={form.control}
          name="callbackUrl"
          label="Callback URL"
          type="url"
          inputMode="url"
          placeholder="https://tokoku.id/webhooks/paysim"
          description="Alamat server kamu yang menerima notifikasi (webhook) saat pembayaran berhasil."
        />
        <AccountFields control={form.control} />
        <Button type="submit" disabled={mutation.isPending || serverErrors.retryIn > 0}>
          {mutation.isPending ? 'Memproses…' : 'Daftar sebagai merchant'}
        </Button>
      </FieldGroup>
    </form>
  )
}
