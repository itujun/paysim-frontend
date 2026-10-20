/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      // Same-origin seperti production (Caddy: /api/* → backend), jadi tanpa CORS
      // dan cookie refresh (SameSite=Strict; Path=/api/auth) terkirim apa adanya.
      proxy: {
        '/api': { target: env.DEV_API_PROXY_TARGET || 'http://localhost:8080' },
      },
    },
    test: {
      // Default node; test komponen memilih jsdom lewat komentar `// @vitest-environment jsdom`.
      setupFiles: ['./src/test/setup.ts'],
      // > asyncUtilTimeout (setup.ts) agar findBy yang menunggu lama gagal dengan pesannya sendiri.
      testTimeout: 15_000,
    },
  }
})
