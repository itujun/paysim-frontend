import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      // Type-aware: menangkap promise yang tidak di-await (mutasi uang, refresh token).
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
      // Terakhir: matikan aturan gaya yang bentrok dengan Prettier.
      prettier,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    // Komponen shadcn hasil generate mengekspor komponen + varian (cva) dari file yang sama.
    files: ['src/components/ui/**/*.tsx'],
    // Kode bawaan shadcn (di-generate ulang lewat CLI): aturan gaya ketat tidak ditegakkan
    // agar file vendor tidak perlu disunting manual setiap `shadcn add`.
    rules: {
      'react-refresh/only-export-components': 'off',
      '@typescript-eslint/prefer-nullish-coalescing': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/array-type': 'off',
    },
  },
  {
    // Test: `calls[0]!` setelah assert jumlah panggilan lebih jelas daripada guard berulang.
    files: ['src/**/*.test.{ts,tsx}'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
])
