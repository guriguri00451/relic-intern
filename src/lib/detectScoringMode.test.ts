import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { detectScoringMode } from './detectScoringMode'
import { getScoringMode } from './scoringModes'

const makeImage = (name: string) => new File(['x'.repeat(10)], name, { type: 'image/jpeg' })

async function detect(name: string) {
  const promise = detectScoringMode(makeImage(name))
  await vi.advanceTimersByTimeAsync(1000)
  return promise
}

describe('detectScoringMode', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('does not resolve before about one second has passed', async () => {
    let isResolved = false
    void detectScoringMode(makeImage('a.jpg')).then(() => {
      isResolved = true
    })
    await vi.advanceTimersByTimeAsync(999)
    expect(isResolved).toBe(false)
  })

  it('returns a DetectionResult consistent with the scoring mode master', async () => {
    const result = await detect('score.jpg')
    const mode = getScoringMode(result.scoringMode)
    expect(result).toEqual({
      brand: mode.brand,
      scoringMode: mode.id,
      candidateModels: mode.candidateModels,
      isSpecialMode: false,
    })
  })

  it('returns the same result for the same file', async () => {
    expect(await detect('same.jpg')).toEqual(await detect('same.jpg'))
  })

  it('returns isSpecialMode true when the filename contains special', async () => {
    const result = await detect('SPECIAL_mode.png')
    expect(result.isSpecialMode).toBe(true)
  })
})
