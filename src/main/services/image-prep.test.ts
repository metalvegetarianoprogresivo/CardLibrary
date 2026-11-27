import { describe, expect, it } from 'vitest'
import { MAX_IMAGE_BYTES } from '../../shared/identify'
import { assertJpeg, fitWithin } from './image-prep'

describe('assertJpeg', () => {
  it('accepts bytes that start with the JPEG signature', () => {
    expect(() => assertJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1]))).not.toThrow()
  })

  it('rejects PNG bytes', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(() => assertJpeg(png)).toThrow(/JPEG/)
  })

  it('rejects empty and truncated data', () => {
    expect(() => assertJpeg(new Uint8Array(0))).toThrow(/vacía/)
    expect(() => assertJpeg(new Uint8Array([0xff, 0xd8]))).toThrow(/JPEG/)
  })

  it('rejects data over the size limit', () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1)
    big.set([0xff, 0xd8, 0xff])
    expect(() => assertJpeg(big)).toThrow(/grande/)
  })

  it('fails with the validation code', () => {
    try {
      assertJpeg(new Uint8Array([1, 2, 3]))
      expect.unreachable()
    } catch (error) {
      expect(error).toMatchObject({ code: 'validation' })
    }
  })
})

describe('fitWithin', () => {
  it('scales a landscape capture to the maximum, keeping the aspect ratio', () => {
    expect(fitWithin(3840, 2160)).toEqual({ width: 1568, height: 882 })
  })

  it('scales a portrait capture on its height', () => {
    expect(fitWithin(2160, 3840)).toEqual({ width: 882, height: 1568 })
  })

  it('never enlarges a small image', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(1568, 1000)).toEqual({ width: 1568, height: 1000 })
  })

  it('keeps at least one pixel on the short side', () => {
    expect(fitWithin(100000, 10)).toEqual({ width: 1568, height: 1 })
  })
})
