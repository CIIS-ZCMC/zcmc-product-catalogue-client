import { afterEach, describe, expect, it, vi } from 'vitest'

import { compressProductImage, uploadErrorMessage } from '../image'

describe('compressProductImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('returns small files unchanged', async () => {
    const small = new File([new Uint8Array(1024)], 'small.jpg', { type: 'image/jpeg' })
    const result = await compressProductImage(small, { maxBytes: 5000 })
    expect(result).toBe(small)
  })

  it('skips animated GIFs even when larger than maxBytes', async () => {
    const gif = new File([new Uint8Array(2 * 1024 * 1024)], 'spin.gif', { type: 'image/gif' })
    const result = await compressProductImage(gif, { maxBytes: 850 * 1024 })
    expect(result).toBe(gif)
  })

  it('falls back safely when browser canvas APIs are unavailable', async () => {
    const big = new File([new Uint8Array(2 * 1024 * 1024)], 'photo.jpg', { type: 'image/jpeg' })
    const result = await compressProductImage(big, { maxBytes: 850 * 1024 })
    expect(result).toBe(big)
  })

  it('compresses oversized raster images using canvas', async () => {
    const big = new File([new Uint8Array(3 * 1024 * 1024)], 'phone-photo.png', { type: 'image/png' })
    const closeSpy = vi.fn()
    const fillRectSpy = vi.fn()
    const drawImageSpy = vi.fn()

    vi.stubGlobal('URL', { createObjectURL: vi.fn(), revokeObjectURL: vi.fn() })
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 3200, height: 2400, close: closeSpy }),
    )
    vi.stubGlobal('document', {
      createElement: vi.fn(() => ({
        width: 0,
        height: 0,
        getContext: () => ({ fillStyle: '', fillRect: fillRectSpy, drawImage: drawImageSpy }),
        toBlob: (cb, type) => cb(new Blob([new Uint8Array(200 * 1024)], { type })),
      })),
    })

    const result = await compressProductImage(big, { maxBytes: 850 * 1024, maxDimension: 1600 })
    expect(result).not.toBe(big)
    expect(result.name).toBe('phone-photo.jpg')
    expect(result.type).toBe('image/jpeg')
    expect(result.size).toBe(200 * 1024)
    expect(closeSpy).toHaveBeenCalledTimes(1)
  })
})

describe('uploadErrorMessage', () => {
  it('explains network and proxy 413 CORS failures instead of showing raw Failed to fetch', () => {
    const msg = uploadErrorMessage(new TypeError('Failed to fetch'))
    expect(msg).toContain('Upload failed before reaching the server')
  })

  it('preserves structured server validation error messages', () => {
    const msg = uploadErrorMessage(new Error('The file must not be greater than 10240 kilobytes.'))
    expect(msg).toBe('The file must not be greater than 10240 kilobytes.')
  })
})
