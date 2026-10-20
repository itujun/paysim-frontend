import type { ComponentType } from 'react'
import type { RouteObject } from 'react-router'

import { AppShell } from '@/components/app-shell'
import type { NavItem } from '@/components/app-shell'
import { NotFound, RouteError } from '@/components/status-screens'
import type { Role } from '@/lib/auth'
import { HomeRedirect, PublicOnly, RequireAuth } from '@/routes/guards'

/** Halaman di-lazy-load: tiap role mendapat chunk sendiri, bundle awal tetap kecil. */
function page(load: () => Promise<{ default: ComponentType }>) {
  return async () => ({ Component: (await load()).default })
}

const nav = {
  user: [
    { to: '/user', label: 'Dashboard', end: true },
    { to: '/user/topup', label: 'Top-up' },
    { to: '/user/transfer', label: 'Transfer' },
  ],
  merchant: [{ to: '/merchant', label: 'Dashboard', end: true }],
  admin: [
    { to: '/admin', label: 'Transaksi', end: true },
    { to: '/admin/webhooks', label: 'Webhook' },
    { to: '/admin/refunds', label: 'Refund' },
    { to: '/admin/users', label: 'Akun' },
  ],
} satisfies Record<Role, NavItem[]>

/** Area satu role: guard RBAC → layout → halaman. */
function roleArea(role: Role, children: RouteObject[]): RouteObject {
  return {
    path: role,
    element: <RequireAuth roles={[role]} />,
    children: [{ element: <AppShell nav={nav[role]} />, children }],
  }
}

export const routes: RouteObject[] = [
  {
    path: '/',
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomeRedirect /> },
      {
        element: <PublicOnly />,
        children: [
          { path: 'login', lazy: page(() => import('@/routes/login')) },
          { path: 'register', lazy: page(() => import('@/routes/register')) },
        ],
      },
      roleArea('user', [
        { index: true, lazy: page(() => import('@/routes/user/dashboard')) },
        { path: 'topup', lazy: page(() => import('@/routes/user/topup')) },
        { path: 'transfer', lazy: page(() => import('@/routes/user/transfer')) },
        // Statis menang atas `:id`: tujuan kembali dari halaman Midtrans.
        { path: 'topups/finish', lazy: page(() => import('@/routes/user/topup-finish')) },
        { path: 'topups/:id', lazy: page(() => import('@/routes/user/topup-status')) },
      ]),
      // Halaman bayar invoice (tujuan checkout_url merchant): di luar /user agar tautan pendek &
      // stabil, tetapi milik role user dengan layout yang sama. Belum login → login lalu kembali.
      {
        path: 'pay/:id',
        element: <RequireAuth roles={['user']} />,
        children: [
          {
            element: <AppShell nav={nav.user} />,
            children: [{ index: true, lazy: page(() => import('@/routes/pay')) }],
          },
        ],
      },
      roleArea('merchant', [
        { index: true, lazy: page(() => import('@/routes/merchant/dashboard')) },
      ]),
      roleArea('admin', [
        { index: true, lazy: page(() => import('@/routes/admin/dashboard')) },
        { path: 'webhooks', lazy: page(() => import('@/routes/admin/webhooks')) },
        { path: 'refunds', lazy: page(() => import('@/routes/admin/refunds')) },
        { path: 'users', lazy: page(() => import('@/routes/admin/users')) },
      ]),
      { path: '*', element: <NotFound /> },
    ],
  },
]
