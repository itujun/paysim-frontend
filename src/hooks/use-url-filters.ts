import { useSearchParams } from 'react-router'

import { parseLocalDate } from '@/lib/datetime'

/**
 * Filter daftar disimpan di URL: bisa dibagikan, tombol back bekerja. `update` mengganti entri
 * history (tanpa menumpuk) dan menghapus nilai kosong — ganti filter = query baru dari halaman
 * pertama (cursor lama tidak berlaku).
 */
export function useUrlFilters<K extends string>() {
  const [params, setParams] = useSearchParams()

  function update(patch: Partial<Record<K, string>>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const key in patch) {
          const value = patch[key]
          if (value === undefined || value === '') next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true },
    )
  }

  return { get: (key: K) => params.get(key) ?? '', update }
}

/** Tanggal `YYYY-MM-DD` dari URL; tidak valid (diketik manual) → '' (diabaikan). */
export function urlDay(value: string): string {
  return parseLocalDate(value) ? value : ''
}
