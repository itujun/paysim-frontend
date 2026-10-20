import '@testing-library/jest-dom/vitest'

import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Halaman di-lazy-load: di mesin sibuk (runner CI, test paralel) memuat chunk + render bisa
// melewati batas default `findBy*`/`waitFor` 1 dtk → flaky (terbukti: test berbeda gagal tiap run
// di bawah beban). 5 dtk tidak memperlambat test yang lulus — findBy selesai begitu elemen ada.
configure({ asyncUtilTimeout: 5000 })

// Tanpa `globals: true`, Testing Library tidak membersihkan DOM otomatis antar test.
afterEach(() => {
  cleanup()
})

// jsdom tidak punya matchMedia (dipakai sonner untuk tema sistem).
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })
}
