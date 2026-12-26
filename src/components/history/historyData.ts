import { effectiveScore, type ScoreInput, type SessionInput } from '@/lib/correction'
import type { ScoreRow, SessionRow } from '@/lib/database.types'
import { SCORING_MODES } from '@/lib/scoringModes'

export interface HistoryRow {
  id: string
  songTitle: string
  rawScore: number
  effectiveScore: number
  sungAt: string
  modeLabel: string
  storeName: string | null
}

export interface SongPoint {
  id: string
  sungAt: string
  /** x 軸用の日付ラベル */
  dateLabel: string
  rawScore: number
  effectiveScore: number
}

export interface SongStats {
  count: number
  bestRaw: number
  bestEffective: number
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

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${date.getMonth() + 1}/${date.getDate()}`
}

function modeLabelOf(scoringMode: string): string {
  // getScoringMode は未知 ID で throw するため、表示用途では ID をそのまま出すフォールバックにする
  return SCORING_MODES.find((mode) => mode.id === scoringMode)?.label ?? scoringMode
}

/** 新しい順の一覧行を作る。補正は全記録から毎回計算する */
export function buildHistoryRows(sessionRows: SessionRow[], scoreRows: ScoreRow[]): HistoryRow[] {
  const sessions = toSessionInputs(sessionRows)
  const scores = toScoreInputs(scoreRows)
  const sessionById = new Map(sessionRows.map((session) => [session.id, session]))
  return scores
    .map((score) => {
      const session = sessionById.get(score.sessionId)
      return {
        id: score.id,
        songTitle: score.songTitle,
        rawScore: score.rawScore,
        effectiveScore: effectiveScore(score, sessions, scores),
        sungAt: score.sungAt,
        modeLabel: session ? modeLabelOf(session.scoring_mode) : '不明',
        storeName: session?.store_name ?? null,
      }
    })
    .sort((a, b) => Date.parse(b.sungAt) - Date.parse(a.sungAt))
}

/** 部分一致・大文字小文字無視。空白のみの入力は絞り込みなし */
export function filterRowsByTitle(rows: HistoryRow[], query: string): HistoryRow[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return rows
  return rows.filter((row) => row.songTitle.toLowerCase().includes(needle))
}

/** デコード失敗（不正な % シーケンス）は null */
export function decodeSongTitle(param: string | undefined): string | null {
  if (param === undefined) return null
  try {
    return decodeURIComponent(param)
  } catch {
    return null
  }
}

export function songPath(songTitle: string): string {
  return `/songs/${encodeURIComponent(songTitle)}`
}

/** 曲の全記録を古い順の2本線グラフ用データにする */
export function buildSongSeries(
  songTitle: string,
  sessionRows: SessionRow[],
  scoreRows: ScoreRow[],
): SongPoint[] {
  const sessions = toSessionInputs(sessionRows)
  const scores = toScoreInputs(scoreRows)
  return scores
    .filter((score) => score.songTitle === songTitle)
    .sort((a, b) => Date.parse(a.sungAt) - Date.parse(b.sungAt))
    .map((score) => ({
      id: score.id,
      sungAt: score.sungAt,
      dateLabel: formatDate(score.sungAt),
      rawScore: score.rawScore,
      effectiveScore: effectiveScore(score, sessions, scores),
    }))
}

export function computeSongStats(points: SongPoint[]): SongStats | null {
  if (points.length === 0) return null
  return {
    count: points.length,
    bestRaw: Math.max(...points.map((p) => p.rawScore)),
    bestEffective: Math.max(...points.map((p) => p.effectiveScore)),
  }
}
