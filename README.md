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
├── components/ui/   # komponen shadcn (tambah: npx shadcn@latest add <nama>)
├── lib/             # api-client, auth (sesi + refresh), api-error, query-client
├── App.tsx
└── main.tsx
```

Alias import `@/` → `src/`.
