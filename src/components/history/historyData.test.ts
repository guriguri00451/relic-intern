import { describe, expect, it } from 'vitest'
import type { ScoreRow, SessionRow } from '@/lib/database.types'
import {
  buildHistoryRows,
  buildSongSeries,
  computeSongStats,
  decodeSongTitle,
  filterRowsByTitle,
  formatScore,
  songPath,
} from './historyData'

const session = (id: string, startedAt: string, mode = 'dam_ai', store: string | null = null): SessionRow => ({
  id,
  user_id: 'u',
  brand: 'dam',
  scoring_mode: mode,
  machine_model: null,
  store_name: store,
  started_at: startedAt,
  ended_at: null,
})
const score = (id: string, sessionId: string, title: string, raw: number, sungAt: string): ScoreRow => ({
  id,
  user_id: 'u',
  session_id: sessionId,
  song_title: title,
  raw_score: raw,
  sung_at: sungAt,
})

const sessions = [session('s1', '2026-01-01T10:00:00Z', 'dam_ai', 'A店'), session('s2', '2026-01-02T10:00:00Z')]
const scores = [
  score('a', 's1', 'Song', 90, '2026-01-01T10:05:00Z'),
  score('b', 's2', 'Song', 92, '2026-01-02T10:05:00Z'),
  score('c', 's2', 'Other', 80, '2026-01-02T10:10:00Z'),
]

describe('formatScore', () => {
  it('rounds to 2 decimals', () => expect(formatScore(93.457)).toBe('93.46'))
  it('pads integers', () => expect(formatScore(90)).toBe('90.00'))
})

describe('buildHistoryRows', () => {
  const rows = buildHistoryRows(sessions, scores)
  it('sorts newest first', () => expect(rows.map((r) => r.id)).toEqual(['c', 'b', 'a']))
  it('attaches mode label and store name', () => {
    const row = rows.find((r) => r.id === 'a')
    expect([row?.modeLabel, row?.storeName]).toEqual(['精密採点Ai', 'A店'])
  })
  it('marks unknown session as 不明', () => {
    expect(buildHistoryRows([], [scores[0]])[0].modeLabel).toBe('不明')
  })
  it('returns empty for no scores', () => expect(buildHistoryRows(sessions, [])).toEqual([]))
})

describe('filterRowsByTitle', () => {
  const rows = buildHistoryRows(sessions, [score('x', 's1', 'Lemon', 90, '2026-01-01T10:05:00Z'), ...scores])
  it('matches partially, ignoring case', () => {
    expect(filterRowsByTitle(rows, 'lEM').map((r) => r.id)).toEqual(['x'])
  })
  it('returns all for blank query', () => expect(filterRowsByTitle(rows, '  ')).toHaveLength(4))
  it('returns none when nothing matches', () => expect(filterRowsByTitle(rows, 'zzz')).toEqual([]))
})

describe('decodeSongTitle', () => {
  it('decodes encoded titles', () => expect(decodeSongTitle(encodeURIComponent('夜に駆ける/100%'))).toBe('夜に駆ける/100%'))
  it('returns null for malformed input', () => expect(decodeSongTitle('%E0%A4%A')).toBeNull())
  it('returns null for undefined', () => expect(decodeSongTitle(undefined)).toBeNull())
  it('round-trips with songPath', () => expect(songPath('A B')).toBe('/songs/A%20B'))
})

describe('buildSongSeries / computeSongStats', () => {
  const series = buildSongSeries('Song', sessions, scores)
  it('contains only the song, oldest first', () => expect(series.map((p) => p.id)).toEqual(['a', 'b']))
  it('computes best raw and count', () => {
    expect(computeSongStats(series)).toMatchObject({ count: 2, bestRaw: 92 })
  })
  it('returns null stats for no records', () => expect(computeSongStats([])).toBeNull())
  it('returns empty series for unknown song', () => expect(buildSongSeries('None', sessions, scores)).toEqual([]))
})
