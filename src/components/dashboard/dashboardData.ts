import type { ScoreRow, SessionRow } from '@/lib/database.types'
import {
  modeOffset,
  sessionOffset,
  type ScoreInput,
  type SessionInput,
} from '@/lib/correction'

export const CHART_POINT_LIMIT = 30
export const BEST_SONG_LIMIT = 5

export interface EffectiveScoreEntry {
  id: string
  sessionId: string
  songTitle: string
  rawScore: number
  effectiveScore: number
  sungAt: string
}

export interface ChartPoint {
  id: string
  songTitle: string
  sungAt: string
  effectiveScore: number
}

export interface SongBest {
  songTitle: string
  effectiveScore: number
  rawScore: number
}

export function toSessionInputs(rows: SessionRow[]): SessionInput[] {
  return rows.map((row) => ({ id: row.id, scoringMode: row.scoring_mode, startedAt: row.started_at }))
}

export function toScoreInputs(rows: ScoreRow[]): ScoreInput[] {
  return rows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    songTitle: row.song_title,
    rawScore: row.raw_score,
    sungAt: row.sung_at,
  }))
}

/** 小数第2位まで（93.457 → "93.46"） */
export function formatScore(value: number): string {
  return value.toFixed(2)
}

export function formatSungAt(iso: string): string {
  const date = new Date(iso)
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

// correction.effectiveScore と同じ式だが、セッション単位の調子係数を使い回して全件計算を軽くする
export function computeEffectiveScores(
  sessions: SessionInput[],
  scores: ScoreInput[],
): EffectiveScoreEntry[] {
  const modeBySession = new Map(sessions.map((s) => [s.id, s.scoringMode]))
  const offsetBySession = new Map<string, number>()
  return scores.map((score) => {
    const mode = modeBySession.get(score.sessionId)
    let effective = score.rawScore
    if (mode !== undefined) {
      if (!offsetBySession.has(score.sessionId)) {
        offsetBySession.set(score.sessionId, sessionOffset(score.sessionId, sessions, scores) ?? 0)
      }
      effective =
        score.rawScore -
        modeOffset(mode, score.songTitle, sessions, scores) -
        (offsetBySession.get(score.sessionId) as number)
    }
    return {
      id: score.id,
      sessionId: score.sessionId,
      songTitle: score.songTitle,
      rawScore: score.rawScore,
      effectiveScore: effective,
      sungAt: score.sungAt,
    }
  })
}

/** sung_at 昇順で直近 limit 件 */
export function buildChartPoints(
  entries: EffectiveScoreEntry[],
  limit = CHART_POINT_LIMIT,
): ChartPoint[] {
  return [...entries]
    .sort((a, b) => Date.parse(a.sungAt) - Date.parse(b.sungAt))
    .slice(-limit)
    .map(({ id, songTitle, sungAt, effectiveScore }) => ({ id, songTitle, sungAt, effectiveScore }))
}

/** 曲名完全一致で同一視し、実質スコア最高の記録を曲ごとに1件、降順で上位 limit 曲 */
export function buildSongBests(entries: EffectiveScoreEntry[], limit = BEST_SONG_LIMIT): SongBest[] {
  const bestBySong = new Map<string, EffectiveScoreEntry>()
  for (const entry of entries) {
    const current = bestBySong.get(entry.songTitle)
    if (!current || entry.effectiveScore > current.effectiveScore) {
      bestBySong.set(entry.songTitle, entry)
    }
  }
  return [...bestBySong.values()]
    .sort((a, b) => b.effectiveScore - a.effectiveScore)
    .slice(0, limit)
    .map(({ songTitle, effectiveScore, rawScore }) => ({ songTitle, effectiveScore, rawScore }))
}

/** 終了済みか否かを問わず started_at が最新の来店 */
export function findLatestSession(sessions: SessionRow[]): SessionRow | null {
  let latest: SessionRow | null = null
  for (const session of sessions) {
    if (!latest || Date.parse(session.started_at) > Date.parse(latest.started_at)) latest = session
  }
  return latest
}
