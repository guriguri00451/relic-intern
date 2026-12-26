import { describe, expect, it } from 'vitest'
import type { SessionRow } from '@/lib/database.types'
import { effectiveScore, type ScoreInput, type SessionInput } from '@/lib/correction'
import {
  buildChartPoints,
  buildSongBests,
  computeEffectiveScores,
  findLatestSession,
  formatScore,
  toScoreInputs,
  toSessionInputs,
  type EffectiveScoreEntry,
} from './dashboardData'

function entry(id: string, songTitle: string, effective: number, sungAt: string): EffectiveScoreEntry {
  return { id, sessionId: 's', songTitle, rawScore: effective + 1, effectiveScore: effective, sungAt }
}

describe('formatScore', () => {
  it('rounds to two decimals', () => {
    expect(formatScore(93.457)).toBe('93.46')
  })
  it('pads integers', () => {
    expect(formatScore(90)).toBe('90.00')
  })
})

describe('buildChartPoints', () => {
  it('sorts ascending by sungAt', () => {
    const points = buildChartPoints([
      entry('b', 'x', 80, '2026-01-02T00:00:00Z'),
      entry('a', 'x', 70, '2026-01-01T00:00:00Z'),
    ])
    expect(points.map((p) => p.id)).toEqual(['a', 'b'])
  })
  it('keeps only the latest 30', () => {
    const entries = Array.from({ length: 35 }, (_, i) =>
      entry(`e${i}`, 'x', 80, new Date(Date.UTC(2026, 0, 1, i)).toISOString()),
    )
    const points = buildChartPoints(entries)
    expect(points).toHaveLength(30)
    expect(points[0].id).toBe('e5')
  })
  it('returns empty for no entries', () => {
    expect(buildChartPoints([])).toEqual([])
  })
})

describe('buildSongBests', () => {
  it('keeps the highest effective score per exact song title', () => {
    const bests = buildSongBests([
      entry('1', 'A', 80, '2026-01-01T00:00:00Z'),
      entry('2', 'A', 90, '2026-01-02T00:00:00Z'),
      entry('3', 'a', 95, '2026-01-03T00:00:00Z'),
    ])
    expect(bests.map((b) => [b.songTitle, b.effectiveScore])).toEqual([
      ['a', 95],
      ['A', 90],
    ])
  })
  it('limits to top 5 songs', () => {
    const entries = Array.from({ length: 8 }, (_, i) => entry(`${i}`, `song${i}`, 70 + i, '2026-01-01T00:00:00Z'))
    const bests = buildSongBests(entries)
    expect(bests).toHaveLength(5)
    expect(bests[0].songTitle).toBe('song7')
  })
  it('includes the raw score of the best record', () => {
    expect(buildSongBests([entry('1', 'A', 80, '2026-01-01T00:00:00Z')])[0].rawScore).toBe(81)
  })
})

describe('findLatestSession', () => {
  const base = { user_id: 'u', brand: 'dam', scoring_mode: 'dam_ai', store_name: null, ended_at: null } as unknown
  const make = (id: string, startedAt: string, endedAt: string | null = null) =>
    ({ ...(base as object), id, started_at: startedAt, ended_at: endedAt }) as SessionRow
  it('returns null for no sessions', () => {
    expect(findLatestSession([])).toBeNull()
  })
  it('picks the newest started_at regardless of ended state', () => {
    const latest = findLatestSession([
      make('old', '2026-01-01T00:00:00Z', '2026-01-01T02:00:00Z'),
      make('new', '2026-01-05T00:00:00Z'),
    ])
    expect(latest?.id).toBe('new')
  })
})

describe('computeEffectiveScores', () => {
  it('matches correction.effectiveScore for every score', () => {
    const sessions: SessionInput[] = [
      { id: 's1', scoringMode: 'dam_ai', startedAt: '2026-01-01T00:00:00Z' },
      { id: 's2', scoringMode: 'dam_dx', startedAt: '2026-01-10T00:00:00Z' },
    ]
    const titles = ['A', 'B', 'C']
    const scores: ScoreInput[] = [
      ...titles.map((t, i) => ({ id: `a${i}`, sessionId: 's1', songTitle: t, rawScore: 80 + i, sungAt: '2026-01-01T01:00:00Z' })),
      ...titles.map((t, i) => ({ id: `b${i}`, sessionId: 's2', songTitle: t, rawScore: 85 + i, sungAt: '2026-01-10T01:00:00Z' })),
    ]
    const result = computeEffectiveScores(sessions, scores)
    scores.forEach((score, i) => {
      expect(result[i].effectiveScore).toBeCloseTo(effectiveScore(score, sessions, scores), 10)
    })
  })
  it('falls back to raw score when the session is unknown', () => {
    const result = computeEffectiveScores([], [
      { id: 'x', sessionId: 'missing', songTitle: 'A', rawScore: 77, sungAt: '2026-01-01T00:00:00Z' },
    ])
    expect(result[0].effectiveScore).toBe(77)
  })
})

describe('row converters', () => {
  it('maps DB rows to correction inputs', () => {
    expect(
      toSessionInputs([{ id: 's', scoring_mode: 'dam_ai', started_at: 't' } as SessionRow]),
    ).toEqual([{ id: 's', scoringMode: 'dam_ai', startedAt: 't' }])
    expect(
      toScoreInputs([
        { id: 'c', session_id: 's', song_title: 'A', raw_score: 90, sung_at: 't' } as never,
      ]),
    ).toEqual([{ id: 'c', sessionId: 's', songTitle: 'A', rawScore: 90, sungAt: 't' }])
  })
})
