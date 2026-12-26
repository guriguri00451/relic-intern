export type Brand = 'dam' | 'joysound'

export interface SessionRow {
  id: string
  user_id: string
  brand: Brand
  scoring_mode: string
  machine_model: string | null
  store_name: string | null
  started_at: string
  ended_at: string | null
}

export interface ScoreRow {
  id: string
  user_id: string
  session_id: string
  song_title: string
  // numeric(6,3) だが supabase-js では number として返ってくる前提
  raw_score: number
  sung_at: string
}

// user_id は DB 側の default auth.uid() に任せるため指定不要
export type SessionInsert = Pick<SessionRow, 'brand' | 'scoring_mode'> &
  Partial<Pick<SessionRow, 'machine_model' | 'store_name' | 'started_at'>>

export type ScoreInsert = Pick<ScoreRow, 'session_id' | 'song_title' | 'raw_score'> &
  Partial<Pick<ScoreRow, 'sung_at'>>

export type SessionUpdate = Partial<Pick<SessionRow, 'ended_at'>>
