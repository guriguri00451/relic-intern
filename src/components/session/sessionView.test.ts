import { describe, expect, it } from 'vitest'
import {
  buildSongRows,
  formatScore,
  parseScoreInput,
  songPath,
  toScoreInput,
  toSessionInput,
  uniqueSongTitles,
} from './sessionView'

describe('formatScore', () => {
  it('rounds to two decimals', () => {
    expect(formatScore(93.457)).toBe('93.46')
  })
  it('pads integers with zeros', () => {
    expect(formatScore(100)).toBe('100.00')
  })
})

describe('parseScoreInput', () => {
  it('accepts three decimals', () => {
    expect(parseScoreInput('93.457')).toEqual({ value: 93.457 })
  })
  it('accepts the boundaries 0 and 100', () => {
    expect(parseScoreInput('0')).toEqual({ value: 0 })
    expect(parseScoreInput('100')).toEqual({ value: 100 })
  })
  it('rejects empty input', () => {
    expect(parseScoreInput('  ')).toHaveProperty('error')
  })
  it('rejects four decimals', () => {
    expect(parseScoreInput('93.4567')).toHaveProperty('error')
  })
  it('rejects values above 100', () => {
    expect(parseScoreInput('100.001')).toHaveProperty('error')
  })
  it('rejects non-numeric text and negatives', () => {
    expect(parseScoreInput('abc')).toHaveProperty('error')
    expect(parseScoreInput('-1')).toHaveProperty('error')
  })
})

describe('uniqueSongTitles', () => {
  it('deduplicates titles', () => {
    const scores = ['b', 'a', 'b'].map((songTitle, i) => ({
      id: String(i),
      sessionId: 's',
      songTitle,
      rawScore: 90,
      sungAt: '2026-01-01T00:00:00Z',
    }))
    expect(uniqueSongTitles(scores)).toEqual(['a', 'b'])
  })
  it('returns empty for no scores', () => {
    expect(uniqueSongTitles([])).toEqual([])
  })
})

describe('songPath', () => {
  it('encodes the title', () => {
    expect(songPath('A/B 曲')).toBe(`/songs/${encodeURIComponent('A/B 曲')}`)
  })
})

describe('row conversion', () => {
  it('maps a session row', () => {
    expect(
      toSessionInput({
        id: 's1',
        user_id: 'u',
        brand: 'dam',
        scoring_mode: 'dam_ai',
        machine_model: null,
        store_name: null,
        started_at: 't',
        ended_at: null,
      }),
    ).toEqual({ id: 's1', scoringMode: 'dam_ai', startedAt: 't' })
  })
  it('maps a score row', () => {
    expect(
      toScoreInput({
        id: 'c1',
        user_id: 'u',
        session_id: 's1',
        song_title: 'x',
        raw_score: 90,
        sung_at: 't',
      }),
    ).toEqual({ id: 'c1', sessionId: 's1', songTitle: 'x', rawScore: 90, sungAt: 't' })
  })
})

describe('buildSongRows', () => {
  const sessions = [{ id: 's1', scoringMode: 'dam_ai', startedAt: '2026-01-01T00:00:00Z' }]
  it('uses the raw score when there is no history to correct against', () => {
    const scores = [
      { id: 'c1', sessionId: 's1', songTitle: 'x', rawScore: 90, sungAt: '2026-01-01T00:10:00Z' },
    ]
    expect(buildSongRows('s1', sessions, scores)).toEqual([
      { id: 'c1', songTitle: 'x', rawScore: 90, effective: 90, isBest: false },
    ])
  })
  it('returns only rows of the given session', () => {
    const scores = [
      { id: 'c1', sessionId: 'other', songTitle: 'x', rawScore: 90, sungAt: '2026-01-01T00:10:00Z' },
    ]
    expect(buildSongRows('s1', sessions, scores)).toEqual([])
  })
})
