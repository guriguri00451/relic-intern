import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// 未設定のまま起動すると supabase-js が分かりにくいエラーを出すため、原因をここで明示する
if (!supabaseUrl || !supabaseAnonKey) {
  const missing = [
    !supabaseUrl && 'VITE_SUPABASE_URL',
    !supabaseAnonKey && 'VITE_SUPABASE_ANON_KEY',
  ].filter(Boolean)
  throw new Error(
    `Supabase の環境変数が未設定です: ${missing.join(', ')}。.env.example を参考に .env.local を作成し、dev サーバーを再起動してください（Vercel では Environment Variables に設定）。`,
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
