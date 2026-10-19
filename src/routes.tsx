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
  user: [{ to: '/user', label: 'Dashboard', end: true }],
  merchant: [{ to: '/merchant', label: 'Dashboard', end: true }],
  admin: [{ to: '/admin', label: 'Dashboard', end: true }],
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
      roleArea('user', [{ index: true, lazy: page(() => import('@/routes/user/dashboard')) }]),
      roleArea('merchant', [
        { index: true, lazy: page(() => import('@/routes/merchant/dashboard')) },
      ]),
      roleArea('admin', [{ index: true, lazy: page(() => import('@/routes/admin/dashboard')) }]),
      { path: '*', element: <NotFound /> },
    ],
  },
]
