import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type {
  Brand,
  ScoreInsert,
  ScoreRow,
  SessionInsert,
  SessionRow,
  SessionUpdate,
} from './database.types'

const MAX_SONG_TITLE_LENGTH = 100
const MIN_RAW_SCORE = 0
const MAX_RAW_SCORE = 100

const BRANDS: readonly Brand[] = ['dam', 'joysound']
const MAX_STORE_NAME_LENGTH = 100

// Error.message は画面表示用の固定文言のみ。Postgres/RLS の文言は cause と console.error（開発者向け）に逃がす
function fail(operation: string, cause: { message: string }): never {
  console.error(`[repository] ${operation}に失敗しました`, cause)
  throw new Error(`${operation}に失敗しました`, { cause })
}

function validateSessionInput(input: SessionInsert): SessionInsert {
  if (!BRANDS.includes(input.brand)) {
    throw new Error('カラオケの機種（DAM / JOYSOUND）が正しくありません')
  }
  const storeName = input.store_name?.trim()
  if (storeName && storeName.length > MAX_STORE_NAME_LENGTH) {
    throw new Error(`店名は${MAX_STORE_NAME_LENGTH}文字以内で入力してください`)
  }
  return { ...input, store_name: storeName || undefined }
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
  async function getSession(id: string): Promise<SessionRow | null> {
    const { data, error } = await client.from('sessions').select().eq('id', id).maybeSingle()
    if (error) fail('来店の取得', error)
    return (data as SessionRow | null) ?? null
  }

  return {
    async createSession(input: SessionInsert): Promise<SessionRow> {
      const validated = validateSessionInput(input)
      const { data, error } = await client.from('sessions').insert(validated).select().single()
      if (error) fail('来店の開始', error)
      return data as SessionRow
    },

    // ended_at が null の行だけ更新する。再実行で終了時刻を上書きしないため
    async endSession(id: string): Promise<SessionRow> {
      const update: SessionUpdate = { ended_at: new Date().toISOString() }
      const { data, error } = await client
        .from('sessions')
        .update(update)
        .eq('id', id)
        .is('ended_at', null)
        .select()
        .maybeSingle()
      if (error) fail('来店の終了', error)
      if (data) return data as SessionRow

      // 0件ヒット: 存在しない（RLS 含む）か、既に終了済み
      const existing = await getSession(id)
      if (!existing) throw new Error('来店が見つかりません')
      return existing
    },

    getSession,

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
      const { data, error } = await client.from('scores').delete().eq('id', id).select('id')
      if (error) fail('記録の削除', error)
      // RLS で弾かれた場合もエラーにならず0件になるため、件数で成否を判定する
      if (data?.length !== 1) throw new Error('削除対象の記録が見つかりません')
    },

    // scores は DB の cascade で一緒に消える
    async deleteSession(id: string): Promise<void> {
      const { data, error } = await client.from('sessions').delete().eq('id', id).select('id')
      if (error) fail('来店の削除', error)
      // RLS で弾かれた場合もエラーにならず0件になるため、件数で成否を判定する
      if (data?.length !== 1) throw new Error('削除対象の来店が見つかりません')
    },
  }
}

export type Repository = ReturnType<typeof createRepository>

export const repository = createRepository(supabase)
