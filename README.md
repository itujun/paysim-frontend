# PaySim Frontend

SPA React untuk [PaySim](../paysim-backend), simulasi Payment Gateway & E-Wallet: dashboard user (wallet, top-up, transfer), merchant, dan admin dalam satu aplikasi dengan tampilan per role.

**Stack:** React 19 · TypeScript 6 (strict) · Vite 8 · Tailwind CSS v4 · shadcn/ui (Radix, preset Nova) · ESLint (typescript-eslint type-aware) · Prettier

## Menjalankan Lokal

Prasyarat: Node.js 24 (`.nvmrc`), backend berjalan di `localhost:8080` (lihat README `paysim-backend`).

```bash
npm install
npm run dev          # http://localhost:5173
```

Request `/api/*` diteruskan proxy Vite ke backend. Browser hanya melihat **satu origin**, sama seperti production (Caddy menyajikan build statis dan meneruskan `/api/*`), sehingga:

- tidak perlu CORS;
- cookie refresh token (`HttpOnly; SameSite=Strict; Path=/api/auth`) terkirim apa adanya.

Target proxy bisa diganti lewat `DEV_API_PROXY_TARGET` (salin `.env.example` → `.env`). Variabel ini hanya dibaca `vite.config.ts`, tidak masuk bundle.

## Perintah

| Perintah                          | Fungsi                                             |
| --------------------------------- | -------------------------------------------------- |
| `npm run dev`                     | Dev server + HMR                                   |
| `npm run build`                   | Typecheck (`tsc -b`) + build production ke `dist/` |
| `npm run lint` / `lint:fix`       | ESLint, gagal bila ada warning                     |
| `npm run format` / `format:check` | Prettier (+ urutkan class Tailwind)                |
| `npm run typecheck`               | Typecheck saja                                     |
| `npm test` / `test:watch`         | Unit test (Vitest)                                 |

CI (`.github/workflows/ci.yml`): lint → format check → test → typecheck + build → `npm audit` dependency production.

## Struktur

```
src/
├── components/      # app-shell (layout ber-login), status-screens, page-header
│   └── ui/          # komponen shadcn (tambah: npx shadcn@latest add <nama>)
├── features/auth/   # login/register (form + Zod), pemulihan sesi, useSession, role → halaman awal
├── features/wallet/ # saldo, riwayat (infinite query + filter di URL), query key `walletKeys`
├── lib/             # api-client, auth (sesi + refresh), api-error, query-client, money, datetime
├── routes/          # guards (RequireAuth, PublicOnly), halaman per role (lazy-load)
├── routes.tsx       # definisi route (React Router v7, data router)
├── test/            # setup Vitest + fake backend (fake-api.ts)
├── App.tsx
└── main.tsx
```

Routing: `/` → dashboard sesuai role atau `/login`; `/user/*`, `/merchant/*`, `/admin/*` dijaga `RequireAuth` (role lain → halaman "Akses ditolak"). Saat reload, sesi dipulihkan lewat `POST /api/auth/refresh` (cookie HttpOnly); server tidak terjangkau → tombol "Coba lagi", bukan diusir ke login. RBAC frontend hanya untuk UX — penegakan tetap di backend.

Alias import `@/` → `src/`.
