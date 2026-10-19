import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
// RouterProvider dari 'react-router' (bukan 'react-router/dom'): di Vitest keduanya ter-resolve ke
// salinan modul berbeda sehingga konteks router tidak terbaca.
import { createMemoryRouter, parsePath, RouterProvider } from 'react-router'

import { Toaster } from '@/components/ui/sonner'
import { bindSessionToCache } from '@/features/auth/session-cache'
import { createQueryClient } from '@/lib/query-client'
import { routes } from '@/routes'

/** Render aplikasi lengkap (route asli + guard) di memory router. */
export function renderApp(path: string, state?: unknown) {
  const queryClient = createQueryClient()
  const unbind = bindSessionToCache(queryClient)
  const router = createMemoryRouter(routes, { initialEntries: [{ ...parsePath(path), state }] })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  )
  return { router, queryClient, unbind }
}
