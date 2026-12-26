import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type {
  ScoreInsert,
  ScoreRow,
  SessionInsert,
  SessionRow,
  SessionUpdate,
} from './database.types'

const MAX_SONG_TITLE_LENGTH = 100
const MIN_RAW_SCORE = 0
const MAX_RAW_SCORE = 100

// 画面に出す前提のため、supabase の message のみを付与し内部情報（スタック等）は含めない
function fail(operation: string, cause: { message: string }): never {
  throw new Error(`${operation}に失敗しました: ${cause.message}`)
}

// DB の check 制約と同じ範囲をクライアントでも検証し、無駄な往復を避ける
function validateScoreInput(input: ScoreInsert): ScoreInsert {
  const songTitle = input.song_title.trim()
  if (songTitle.length < 1 || songTitle.length > MAX_SONG_TITLE_LENGTH) {
    throw new Error(`曲名は1〜${MAX_SONG_TITLE_LENGTH}文字で入力してください`)
  }
  if (
    !Number.isFinite(input.raw_score) ||
    input.raw_score < MIN_RAW_SCORE ||
    input.raw_score > MAX_RAW_SCORE
  ) {
    throw new Error(`素点は${MIN_RAW_SCORE}〜${MAX_RAW_SCORE}の数値で入力してください`)
  }
  return { ...input, song_title: songTitle }
}

export function createRepository(client: SupabaseClient) {
  return {
    async createSession(input: SessionInsert): Promise<SessionRow> {
      const { data, error } = await client.from('sessions').insert(input).select().single()
      if (error) fail('来店の開始', error)
      return data as SessionRow
    },

    async endSession(id: string): Promise<SessionRow> {
      const update: SessionUpdate = { ended_at: new Date().toISOString() }
      const { data, error } = await client
        .from('sessions')
        .update(update)
        .eq('id', id)
        .select()
        .single()
      if (error) fail('来店の終了', error)
      return data as SessionRow
    },

    async getSession(id: string): Promise<SessionRow | null> {
      const { data, error } = await client.from('sessions').select().eq('id', id).maybeSingle()
      if (error) fail('来店の取得', error)
      return (data as SessionRow | null) ?? null
    },

    async listSessions(): Promise<SessionRow[]> {
      const { data, error } = await client
        .from('sessions')
        .select()
        .order('started_at', { ascending: false })
      if (error) fail('来店一覧の取得', error)
      return (data ?? []) as SessionRow[]
    },

    async addScore(input: ScoreInsert): Promise<ScoreRow> {
      const validated = validateScoreInput(input)
      const { data, error } = await client.from('scores').insert(validated).select().single()
      if (error) fail('記録の追加', error)
      return data as ScoreRow
    },

    // 補正計算はクライアントで毎回行うため全件を取得する
    async listScores(): Promise<ScoreRow[]> {
      const { data, error } = await client
        .from('scores')
        .select()
        .order('sung_at', { ascending: true })
      if (error) fail('記録一覧の取得', error)
      return (data ?? []) as ScoreRow[]
    },

    async deleteScore(id: string): Promise<void> {
      const { error } = await client.from('scores').delete().eq('id', id)
      if (error) fail('記録の削除', error)
    },

    // scores は DB の cascade で一緒に消える
    async deleteSession(id: string): Promise<void> {
      const { error } = await client.from('sessions').delete().eq('id', id)
      if (error) fail('来店の削除', error)
    },
  }
}

export type Repository = ReturnType<typeof createRepository>

export const repository = createRepository(supabase)
