import {
  effectiveScore,
  isPersonalBest,
  type ScoreInput,
  type SessionInput,
} from '@/lib/correction'
import type { ScoreRow, SessionRow } from '@/lib/database.types'

export const MIN_RAW_SCORE = 0
export const MAX_RAW_SCORE = 100
const MAX_SCORE_DECIMALS = 3
const SCORE_PATTERN = /^\d{1,3}(\.\d{1,3})?$/

export function toSessionInput(row: SessionRow): SessionInput {
  return { id: row.id, scoringMode: row.scoring_mode, startedAt: row.started_at }
}

export function toScoreInput(row: ScoreRow): ScoreInput {
  return {
    id: row.id,
    sessionId: row.session_id,
    songTitle: row.song_title,
    rawScore: row.raw_score,
    sungAt: row.sung_at,
  }
}

/** 点数は小数第2位まで表示（93.457 → 93.46） */
export function formatScore(value: number): string {
  return value.toFixed(2)
}

export type ScoreParseResult = { value: number } | { error: string }

export function parseScoreInput(text: string): ScoreParseResult {
  const trimmed = text.trim()
  if (trimmed === '') return { error: '点数を入力してください' }
  if (!SCORE_PATTERN.test(trimmed)) {
    return { error: `点数は小数${MAX_SCORE_DECIMALS}桁までの数値で入力してください` }
  }
  const value = Number(trimmed)
  if (value < MIN_RAW_SCORE || value > MAX_RAW_SCORE) {
    return { error: `点数は${MIN_RAW_SCORE}〜${MAX_RAW_SCORE}で入力してください` }
  }
  return { value }
}

/** 入力補完用。過去に歌った曲名を重複なしで返す */
export function uniqueSongTitles(scores: ScoreInput[]): string[] {
  return [...new Set(scores.map((score) => score.songTitle))].sort((a, b) =>
    a.localeCompare(b, 'ja'),
  )
}

export interface SongRow {
  id: string
  songTitle: string
  rawScore: number
  effective: number
  isBest: boolean
}

/** セッション内の記録ごとに、全記録から再計算した実質スコアと自己ベスト判定を返す */
export function buildSongRows(
  sessionId: string,
  sessions: SessionInput[],
  scores: ScoreInput[],
): SongRow[] {
  return scores
    .filter((score) => score.sessionId === sessionId)
    .map((score) => ({
      id: score.id,
      songTitle: score.songTitle,
      rawScore: score.rawScore,
      effective: effectiveScore(score, sessions, scores),
      isBest: isPersonalBest(score, sessions, scores),
    }))
}

export function songPath(songTitle: string): string {
  return `/songs/${encodeURIComponent(songTitle)}`
}
