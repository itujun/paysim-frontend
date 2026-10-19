# PaySim Frontend — Panduan Konteks Claude Code

Aplikasi Single Page Application (SPA) untuk PaySim dengan tampilan berbasis role: `user`, `merchant`, dan `admin`.

## Tech Stack Utama

- Core: React 19.2.x + TypeScript + Vite
- Styling & UI: Tailwind CSS v4 + `shadcn/ui`
- Data Fetching & State: TanStack Query
- Validasi Form: Zod (aturan validasi harus selaras dengan backend)

## Perintah Utama (Commands)

- Jalankan dev server: `npm run dev`
- Cek tipe & build: `npm run build`
- Jalankan linter: `npm run lint`

## Struktur Folder & Arsitektur

- `src/routes/`: Halaman spesifik per role (`user/`, `merchant/`, `admin/`).
- `src/routes.tsx`: Konfigurasi routing utama beserta route guard berbasis role (RBAC).
- `src/features/`: Modul fitur terisolasi (`wallet/`, `payment/`, `refund/`), masing-masing berisi `{api.ts, types.ts, components/}`.
- `src/components/`: Komponen UI reusable (`shadcn/ui`).
- `src/lib/auth.ts`: Manajemen token dan alur rotasi refresh-token.
- `src/lib/api-client.ts`: Wrapper HTTP client terpusat dengan interceptor otomatis untuk menangani HTTP `401` (refresh token) dan parsing format error backend `{ "error": { "code", "message" } }`.

## Aturan Implementasi Fitur

1. **Top-Up Dua Jalur:** Dashboard User wajib mendukung 2 jalur top-up: jalur utama via Midtrans Sandbox (Snap.js / redirect URL) dan jalur cadangan berlabel jelas "Top-up Simulasi Instan" untuk ketahanan demo.
2. **Jangan Optimistic Update pada Saldo:** Saldo di UI hanya boleh diperbarui dari data server (re-fetch/invalidate query TanStack Query), bukan dihitung manual di sisi client.
3. **Idempotency-Key:** Sertakan header `Idempotency-Key` (UUID unik per aksi submit) pada request mutasi penting: transfer P2P, create payment request, dan create refund.

## Aturan Efisiensi Token (Instruksi Respons Claude)

- Jawab singkat, padat, dan langsung pada kode tanpa penjelasan pengantar yang panjang.
- Gunakan komponen `shadcn/ui` yang sudah ada di `src/components/` sebelum membuat komponen baru dari nol.
