# PaySim Frontend — Panduan Konteks Claude Code

Aplikasi Single Page Application (SPA) untuk PaySim dengan tampilan berbasis role: `user`, `merchant`, dan `admin`.
Kontrak API, keputusan, dan status task ada di repo backend: `../paysim-backend/docs/progress.md` (baca saat menyentuh integrasi API).

## Tech Stack Utama

- Core: React 19.2.x + TypeScript 6 (strict, `noUncheckedIndexedAccess`) + Vite 8
- Styling & UI: Tailwind CSS v4 (konfigurasi di `src/index.css`, tanpa `tailwind.config.ts`) + `shadcn/ui` (Radix, preset Nova)
- Data Fetching & State: TanStack Query
- Validasi Form: Zod (aturan validasi harus selaras dengan backend)

## Perintah Utama (Commands)

- Jalankan dev server: `npm run dev` (proxy `/api` → backend `localhost:8080`, ubah lewat `DEV_API_PROXY_TARGET`)
- Cek tipe & build: `npm run build` (typecheck saja: `npm run typecheck`)
- Linter: `npm run lint` (gagal bila ada warning) · Format: `npm run format` / `npm run format:check`
- Test: `npm test` (Vitest, `*.test.ts(x)` di samping file yang diuji; test komponen pakai `// @vitest-environment jsdom` + `setupFakeApi()` dari `src/test/fake-api.ts`)
- Tambah komponen shadcn: `npx shadcn@latest add <nama>`

## Struktur Folder & Arsitektur

- `src/routes/`: Halaman spesifik per role (`user/`, `merchant/`, `admin/`).
- `src/routes.tsx`: Konfigurasi routing (React Router v7, halaman di-lazy-load lewat `page()`), area role lewat `roleArea()`; guard di `src/routes/guards.tsx` (`RequireAuth`, `PublicOnly` — satu-satunya tempat redirect pasca-login, `HomeRedirect`). Route baru per role: tambah ke `roleArea(...)` + item `nav`.
- `src/features/auth/`: `useSession()` (store sesi), `useSessionRestore()` (pemulihan sesi saat muat), `logout()`, `roleHome`.
- `src/features/`: Modul fitur terisolasi (`wallet/`, `payment/`, `refund/`), masing-masing berisi `{api.ts, types.ts, components/}`.
- `src/components/`: Komponen UI reusable (`shadcn/ui`).
- `src/lib/auth.ts`: Manajemen token dan alur rotasi refresh-token.
- `src/lib/api-client.ts`: Wrapper HTTP client terpusat dengan interceptor otomatis untuk menangani HTTP `401` (refresh token) dan parsing format error backend `{ "error": { "code", "message" } }`.
- Import memakai alias `@/` (→ `src/`).

## Kontrak API (WAJIB)

1. **Satu origin:** Panggil API dengan path relatif `/api/...` (dev lewat proxy Vite, production lewat Caddy). Jangan menambah base URL absolut atau konfigurasi CORS.
2. **Dua bentuk response, dibungkus hanya di `lib/api-client.ts`:** endpoint resource → `{ data, meta? }` (unwrap di `apiGet`/`apiPost`; `meta.next_cursor` wajib dipertahankan untuk list); endpoint auth (`/api/auth/*`) → objek langsung tanpa envelope (`authPost`, hanya dipakai `features/auth/api.ts`). `features/*/api.ts` lain tidak boleh tahu soal envelope.
3. **Token:** access token (JSON body login/refresh) disimpan di memori, bukan `localStorage`. Refresh token ada di cookie `HttpOnly` yang dikirim browser otomatis — jangan dibaca/disimpan JS. `401` dengan `ACCESS_TOKEN_EXPIRED` → refresh lalu ulang request; `UNAUTHORIZED`/refresh gagal → ke halaman login.
4. **Refresh single-flight:** hanya boleh ada satu `POST /api/auth/refresh` berjalan; request lain menunggu hasilnya. Dua refresh serentak dengan cookie sama dianggap reuse oleh backend dan seluruh sesi dicabut.
5. **Uang selalu string desimal** (`"150000.05"`) di request maupun response — number JSON ditolak `400`. Tampilkan via `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' })`; jangan `parseFloat` untuk aritmetika.
6. **Error:** tampilkan berdasarkan `error.code`, bukan teks (`ApiError` di `lib/api-error.ts`). Input salah bisa `400 VALIDATION_ERROR` (aturan isi) **atau** `400 BAD_REQUEST` (JSON/tipe salah, mis. `to_wallet_id` bukan UUID) — validasi bentuk (UUID, format nominal) dengan Zod sebelum kirim. `429 RATE_LIMITED` → baca header `Retry-After` (detik), tampilkan hitung mundur, jangan retry otomatis sebelum waktunya. `503` → aman diulang. `502 PAYMENT_GATEWAY_ERROR` (Midtrans gagal) → tawarkan top-up simulasi bila tersedia.
7. **Waktu:** filter tanggal dikirim RFC3339 **dengan offset** (`2026-10-01T00:00:00+07:00`, `to` eksklusif). Cursor pagination diperlakukan opaque; ganti filter = reset cursor.

## Konvensi Data & Tampilan

- Uang: `formatIDR` / `formatSignedIDR` (`lib/money.ts`) — memformat string desimal secara eksak (tanpa float). Tanggal: `formatDateTime`, filter hari lokal lewat `localDayRange` (`lib/datetime.ts`).
- Query: definisi `queryOptions`/`infiniteQueryOptions` di `features/<fitur>/queries.ts` beserta key factory (`walletKeys`). Setelah mutasi saldo → `invalidateQueries({ queryKey: walletKeys.all })`.
- Filter list disimpan di URL search params (bisa dibagikan, tombol back bekerja); nilai URL tidak valid diabaikan.
- Wallet ID singkat: `shortWalletId` (4 awal + 8 akhir — awalan UUIDv7 = timestamp, mirip antar wallet).
- Sinyal fitur backend: `useSimulatedTopupEnabled()` (`features/config/queries.ts`, `GET /api/config`, `staleTime: Infinity`); gagal/memuat = fitur disembunyikan.
- Pindah ke luar SPA (halaman Midtrans) hanya lewat `redirectTo` (`lib/browser.ts`, hanya `https:`); di test di-`vi.mock`.
- Toast sonner menyimpan state global antar test → assert lewat `vi.spyOn(toast, 'success')`, bukan DOM.

## Konvensi Form

- Skema Zod di `features/<fitur>/schemas.ts`, **cermin aturan backend** (sebut file Go sumbernya di komentar; panjang teks dihitung per code point seperti `utf8.RuneCountInString`).
- `react-hook-form` + `zodResolver` (`@hookform/resolvers` v5 — v6 bentrok peer `effect`), field lewat `TextField` (`components/form/text-field.tsx`), submit lewat `useMutation`.
- Error server lewat `useServerErrors(form, fieldMap)`: `VALIDATION_ERROR` (`"field: pesan"`) & `EMAIL_ALREADY_EXISTS` → field terkait, `429` → hitung mundur + submit ditahan, sisanya → `FormAlert`.

## Aturan Implementasi Fitur

1. **Top-Up Dua Jalur:** jalur utama Midtrans Sandbox via **redirect** ke `redirect_url` (bukan Snap.js popup); saldo baru berubah setelah webhook, jadi halaman hasil memantau `GET /api/wallet/topups/:id` (`refetchInterval`, berhenti saat status bukan `pending`). Jalur cadangan berlabel jelas "Top-up Simulasi Instan" / "Mode Simulasi (demo)" — tombol hanya tampil bila `GET /api/config` → `features.simulated_topup === true`; tetap tangani `404` sebagai pertahanan kedua.
2. **Jangan Optimistic Update pada Saldo:** Saldo di UI hanya boleh diperbarui dari data server (re-fetch/invalidate query TanStack Query), bukan dihitung manual di sisi client.
3. **Idempotency-Key** (wajib, tanpa header → `400`) pada mutasi uang: transfer P2P, top-up simulasi, create payment request, dan create refund.
   - Buat `crypto.randomUUID()` saat user menekan tombol (satu aksi = satu key), simpan di state form, pakai ulang key yang sama untuk retry (termasuk setelah `409`, `429`, `503`, atau jaringan putus).
   - Key baru hanya untuk aksi baru: setelah sukses, atau saat user mengubah nominal/tujuan (key lama + payload beda = `422 IDEMPOTENCY_KEY_REUSED`).
   - Pakai hook `useIdempotencyKey()` (`src/hooks/use-idempotency-key.ts`): panggil `keyFor(payload)` di dalam `mutationFn` (key sama selama payload sama), `reset()` setelah sukses, `settle(err)` di `onError` — key dibuang hanya untuk hasil final (`isFinalOutcome`: 4xx selain 409/429), dipertahankan untuk 409/429/5xx/jaringan.
   - `409 IDEMPOTENCY_IN_PROGRESS` sudah diulang otomatis oleh `apiMutate` (3× jeda 1 dtk, key sama). Header `Idempotent-Replayed: true` = hasil lama, jangan tampilkan notifikasi sukses ganda.
4. **Transfer** memakai wallet ID tujuan (ditampilkan di dashboard penerima untuk disalin), bukan email. Alur `TransferForm`: isi → konfirmasi (isian dikunci, belum ada request) → kirim → ringkasan (`reference_id`, `balance_after`). Nominal gaya Indonesia (`25.000,50`, koma = sen) → `"25000.50"`. Wallet sendiri ditolak tanpa request. Hasil final → kembali ke form (error bisnis ke field), hasil belum pasti → tetap di konfirmasi ("Kirim" lagi = key sama).
5. **Halaman bayar `/pay/:id`** (tujuan `checkout_url` invoice merchant): di luar `/user` tetapi milik role user (`roleAreas.user = ['/user', '/pay']` — satu-satunya daftar area untuk "kembali ke halaman asal" setelah login). Belum login → login/daftar (halaman asal ikut lewat `state.from`, termasuk pindah login ↔ register dan ganti tab) → kembali ke `/pay/:id`. Saldo cukup? dibandingkan eksak lewat `toCents` (BigInt sen, tanpa float). `409 PAYMENT_ALREADY_PAID`/`422 PAYMENT_EXPIRED` → ambil ulang tampilan dari server.
6. **Dashboard merchant** (`features/merchant`): profil + saldo (`GET /api/merchant/profile`, saldo selalu dari server), daftar invoice infinite (`GET /api/merchant/payments`, badge status efektif + event webhook terakhir), rotate secret webhook (konfirmasi dulu — secret lama langsung mati — lalu tampil sekali lewat `SecretValue`). Mutasi merchant → `invalidateQueries(merchantKeys.*)`. Secret/API key sekali-tampil selalu lewat `components/secret-value.tsx`.

## Aturan Efisiensi Token (Instruksi Respons Claude)

- Jawab singkat, padat, dan langsung pada kode tanpa penjelasan pengantar yang panjang.
- Gunakan komponen `shadcn/ui` yang sudah ada di `src/components/` sebelum membuat komponen baru dari nol.
- Sebelum menyatakan selesai: `npm run lint`, `npm run format:check`, `npm test`, `npm run build` hijau.
