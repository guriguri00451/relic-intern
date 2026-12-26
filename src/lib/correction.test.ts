import { describe, expect, it } from 'vitest'
import {
  describeSessionOffset,
  effectiveScore,
  isPersonalBest,
  modeOffset,
  sessionOffset,
  type ScoreInput,
  type SessionInput,
} from './correction'

const session = (id: string, scoringMode: string, startedAt: string): SessionInput => ({
  id,
  scoringMode,
  startedAt,
})
const score = (id: string, sessionId: string, songTitle: string, rawScore: number): ScoreInput => ({
  id,
  sessionId,
  songTitle,
  rawScore,
  sungAt: '2026-01-01T00:00:00Z',
})

describe('modeOffset', () => {
  it('returns 0 when the mode has no records', () => {
    const sessions = [session('s1', 'A', '2026-01-01')]
    const scores = [score('a', 's1', 'X', 80)]
    expect(modeOffset('B', 'X', sessions, scores)).toBe(0)
  })

  it('uses song-level average when the song has exactly 2 records in the mode', () => {
    const sessions = [session('s1', 'A', '2026-01-01'), session('s2', 'B', '2026-01-02')]
    const scores = [
      score('a', 's1', 'X', 90),
      score('b', 's1', 'X', 80),
      score('c', 's2', 'X', 70),
      score('d', 's2', 'Y', 10),
    ]
    // mode A の X 平均 85 − X 全モード平均 80
    expect(modeOffset('A', 'X', sessions, scores)).toBeCloseTo(5)
  })

  it('falls back to mode-wide average when the song has only 1 record in the mode', () => {
    const sessions = [session('s1', 'A', '2026-01-01'), session('s2', 'B', '2026-01-02')]
    const scores = [
      score('a', 's1', 'X', 90),
      score('b', 's1', 'Y', 80),
      score('c', 's2', 'X', 70),
      score('d', 's2', 'Z', 60),
    ]
    // mode A 平均 85 − 全体平均 75
    expect(modeOffset('A', 'X', sessions, scores)).toBeCloseTo(10)
  })
})

describe('sessionOffset', () => {
  const past = session('p', 'A', '2026-01-01')
  const today = session('t', 'A', '2026-01-02')

  it('excludes songs without past records and returns null below 3 songs', () => {
    const scores = [
      score('p1', 'p', 'X', 80),
      score('p2', 'p', 'Y', 80),
      score('t1', 't', 'X', 82),
      score('t2', 't', 'Y', 82),
      score('t3', 't', 'NEW', 99),
    ]
    expect(sessionOffset('t', [past, today], scores)).toBeNull()
  })

  it('returns the median when exactly 3 songs have past records', () => {
    const scores = [
      score('p1', 'p', 'X', 80),
      score('p2', 'p', 'Y', 80),
      score('p3', 'p', 'Z', 80),
      score('t1', 't', 'X', 81),
      score('t2', 't', 'Y', 83),
      score('t3', 't', 'Z', 90),
    ]
    // modeOffset は mode A のみなので同曲平均との差分で相殺される前提を避け、実値で検証
    const result = sessionOffset('t', [past, today], scores)
    expect(result).not.toBeNull()
    const mo = (title: string) => modeOffset('A', title, [past, today], scores)
    const residuals = [
      81 - mo('X') - 80,
      83 - mo('Y') - 80,
      90 - mo('Z') - 80,
    ].sort((a, b) => a - b)
    expect(result).toBeCloseTo(residuals[1])
  })

  it('averages the middle two residuals for an even count', () => {
    // 4曲: モード補正を 0 にするため全記録を同一モード・全体平均と一致させる設計は難しいので
    // 同曲同モード2件以上の曲を作らず、モード補正が全曲共通値になることを利用
    const sessions = [past, today]
    const scores = [
      score('p1', 'p', 'A1', 80),
      score('p2', 'p', 'A2', 80),
      score('p3', 'p', 'A3', 80),
      score('p4', 'p', 'A4', 80),
      score('t1', 't', 'A1', 81),
      score('t2', 't', 'A2', 82),
      score('t3', 't', 'A3', 84),
      score('t4', 't', 'A4', 90),
    ]
    // 単一モードなので modeOffset = 0（モード平均 = 全体平均）。残差 1,2,4,10 → 中央値 3
    expect(sessionOffset('t', sessions, scores)).toBeCloseTo(3)
  })

  it('does not include records of the same session in the past average', () => {
    const sessions = [past, today]
    const scores = [
      score('p1', 'p', 'A1', 80),
      score('p2', 'p', 'A2', 80),
      score('p3', 'p', 'A3', 80),
      score('t1', 't', 'A1', 90),
      score('t2', 't', 'A2', 90),
      score('t3', 't', 'A3', 90),
      score('t4', 't', 'A1', 100),
    ]
    // 過去平均は 80 のまま（同セッションの 90/100 を含めない）。A1 の残差は (90,100 の平均 95) − 80 = 15
    // 全曲平均が単一モードなので modeOffset = 0。A2, A3 は 10 → 中央値 10
    expect(sessionOffset('t', sessions, scores)).toBeCloseTo(10)
  })

  it('treats sessions with the same startedAt as not past', () => {
    const twin = session('twin', 'A', '2026-01-01')
    const scores = [
      score('p1', 'p', 'A1', 80),
      score('p2', 'p', 'A2', 80),
      score('p3', 'p', 'A3', 80),
      score('w1', 'twin', 'A1', 90),
      score('w2', 'twin', 'A2', 90),
      score('w3', 'twin', 'A3', 90),
    ]
    expect(sessionOffset('twin', [past, twin], scores)).toBeNull()
  })
})

describe('effectiveScore', () => {
  it('treats null session offset as 0', () => {
    const sessions = [session('s1', 'A', '2026-01-01')]
    const target = score('a', 's1', 'X', 80)
    expect(effectiveScore(target, sessions, [target])).toBe(80)
  })
})

describe('isPersonalBest', () => {
  const sessions = [session('s1', 'A', '2026-01-01'), session('s2', 'A', '2026-01-02')]

  it('is false for the first record of a song', () => {
    const first = score('a', 's1', 'X', 90)
    expect(isPersonalBest(first, sessions, [first])).toBe(false)
  })

  it('is true when exceeding every other record', () => {
    const old = score('a', 's1', 'X', 80)
    const next = score('b', 's2', 'X', 85)
    expect(isPersonalBest(next, sessions, [old, next])).toBe(true)
  })

  it('is false when tied with the best', () => {
    const old = score('a', 's1', 'X', 80)
    const next = score('b', 's2', 'X', 80)
    expect(isPersonalBest(next, sessions, [old, next])).toBe(false)
  })
})

describe('describeSessionOffset', () => {
  it('describes a negative offset as a hard day', () => {
    expect(describeSessionOffset(-1.5)).toBe('今日は全体的に 1.5点 出にくい日')
  })

  it('describes a positive offset as an easy day', () => {
    expect(describeSessionOffset(2)).toBe('今日は全体的に 2.0点 出やすい日')
  })

  it('describes null as insufficient data', () => {
    expect(describeSessionOffset(null)).toBe('データ不足')
  })

  it('treats offsets that round to 0.0 as neutral', () => {
    expect(describeSessionOffset(0.04)).toBe('今日はいつも通りの調子')
  })
})
