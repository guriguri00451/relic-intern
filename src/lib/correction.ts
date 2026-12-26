export interface SessionInput {
  id: string
  scoringMode: string
  startedAt: string
}

export interface ScoreInput {
  id: string
  sessionId: string
  songTitle: string
  rawScore: number
  sungAt: string
}

/** 同曲・同モードの記録がこの件数以上あれば曲単位でモード補正を出す */
const MIN_SAME_SONG_MODE_COUNT = 2
/** 調子係数を出すのに必要な対象曲数（未満はデータ不足） */
const MIN_SONGS_FOR_SESSION_OFFSET = 3
/** 表示上 0.1 未満（小数1桁で 0.0）になる差は「普段通り」として扱う */
const NEUTRAL_DISPLAY_THRESHOLD = 0.05

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function modeBySessionId(sessions: SessionInput[]): Map<string, string> {
  return new Map(sessions.map((session) => [session.id, session.scoringMode]))
}

export function modeOffset(
  scoringMode: string,
  songTitle: string,
  sessions: SessionInput[],
  scores: ScoreInput[],
): number {
  const modes = modeBySessionId(sessions)
  // セッションが見つからない記録はモード不明なので補正計算から除く
  const known = scores.filter((score) => modes.has(score.sessionId))
  const inMode = known.filter((score) => modes.get(score.sessionId) === scoringMode)
  if (inMode.length === 0) return 0

  const sameSong = known.filter((score) => score.songTitle === songTitle)
  const sameSongInMode = sameSong.filter((score) => modes.get(score.sessionId) === scoringMode)
  if (sameSongInMode.length >= MIN_SAME_SONG_MODE_COUNT) {
    return mean(sameSongInMode.map((s) => s.rawScore)) - mean(sameSong.map((s) => s.rawScore))
  }
  return mean(inMode.map((s) => s.rawScore)) - mean(known.map((s) => s.rawScore))
}

/** データ不足（対象曲が3曲未満）は null。呼び出し側で 0 として扱う */
export function sessionOffset(
  sessionId: string,
  sessions: SessionInput[],
  scores: ScoreInput[],
): number | null {
  const session = sessions.find((s) => s.id === sessionId)
  if (!session) return null
  const startedAt = Date.parse(session.startedAt)
  const pastSessionIds = new Set(
    sessions.filter((s) => Date.parse(s.startedAt) < startedAt).map((s) => s.id),
  )
  const pastScores = scores.filter((score) => pastSessionIds.has(score.sessionId))

  const residualsBySong = new Map<string, number[]>()
  for (const score of scores.filter((s) => s.sessionId === sessionId)) {
    const past = pastScores.filter((p) => p.songTitle === score.songTitle)
    if (past.length === 0) continue
    const corrected =
      score.rawScore - modeOffset(session.scoringMode, score.songTitle, sessions, scores)
    const residual = corrected - mean(past.map((p) => p.rawScore))
    residualsBySong.set(score.songTitle, [...(residualsBySong.get(score.songTitle) ?? []), residual])
  }

  // 同じ曲を同セッションで複数回歌っても1曲として数える
  if (residualsBySong.size < MIN_SONGS_FOR_SESSION_OFFSET) return null
  return median([...residualsBySong.values()].map(mean))
}

export function effectiveScore(
  score: ScoreInput,
  sessions: SessionInput[],
  scores: ScoreInput[],
): number {
  const session = sessions.find((s) => s.id === score.sessionId)
  if (!session) return score.rawScore
  return (
    score.rawScore -
    modeOffset(session.scoringMode, score.songTitle, sessions, scores) -
    (sessionOffset(score.sessionId, sessions, scores) ?? 0)
  )
}

/** 同曲の他の全記録の実質スコア最大値を厳密に超えたら true。他記録がない初回は false */
export function isPersonalBest(
  score: ScoreInput,
  sessions: SessionInput[],
  scores: ScoreInput[],
): boolean {
  const others = scores.filter((s) => s.songTitle === score.songTitle && s.id !== score.id)
  if (others.length === 0) return false
  const bestOther = Math.max(...others.map((s) => effectiveScore(s, sessions, scores)))
  return effectiveScore(score, sessions, scores) > bestOther
}

export function describeSessionOffset(offset: number | null): string {
  if (offset === null) return 'データ不足'
  if (Math.abs(offset) < NEUTRAL_DISPLAY_THRESHOLD) return '今日はいつも通りの調子'
  const magnitude = Math.abs(offset).toFixed(1)
  return offset < 0
    ? `今日は全体的に ${magnitude}点 出にくい日`
    : `今日は全体的に ${magnitude}点 出やすい日`
}
