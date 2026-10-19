// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { redirectTo } from '@/lib/browser'

describe('redirectTo', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('https → window.location.assign', () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    redirectTo('https://app.sandbox.midtrans.com/snap/v4/redirection/tok')
    expect(assign).toHaveBeenCalledWith('https://app.sandbox.midtrans.com/snap/v4/redirection/tok')
  })

  it.each(['javascript:alert(1)', 'http://app.sandbox.midtrans.com/x', 'data:text/html,hi'])(
    '%s ditolak tanpa berpindah halaman',
    (url) => {
      const assign = vi.fn()
      vi.stubGlobal('location', { assign })
      expect(() => {
        redirectTo(url)
      }).toThrow(/redirect ditolak/)
      expect(assign).not.toHaveBeenCalled()
    },
  )
})
