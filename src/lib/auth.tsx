import type { AuthError, Session, User } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'

export const MIN_PASSWORD_LENGTH = 8

type AuthContextValue = {
  session: Session | null
  user: User | null
  isLoading: boolean
  signUp: (email: string, password: string) => Promise<{ needsEmailConfirmation: boolean }>
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// ログイン失敗はメール/パスワードどちらが違うかを明かさない（アカウント列挙の防止）
export function toAuthErrorMessage(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'メールアドレスかパスワードが違います'
    case 'user_already_exists':
    case 'email_exists':
      return 'このメールアドレスでは登録できません。ログインをお試しください'
    case 'weak_password':
      return `パスワードが弱すぎます。${MIN_PASSWORD_LENGTH}文字以上で推測されにくいものにしてください`
    case 'email_address_invalid':
    case 'validation_failed':
      return 'メールアドレスの形式を確認してください'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return '試行回数が多すぎます。しばらく待ってからやり直してください'
    case 'signup_disabled':
      return '現在、新規登録を受け付けていません'
    default:
      return error.status === 0 || error.name === 'AuthRetryableFetchError'
        ? '通信に失敗しました。ネットワーク接続を確認してください'
        : '認証に失敗しました。時間をおいてやり直してください'
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let isActive = true
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (isActive) setSession(data.session)
      })
      .catch((error: unknown) => {
        console.error('セッションの取得に失敗しました', error)
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setIsLoading(false)
    })
    return () => {
      isActive = false
      data.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isLoading,
      // 確認メールOFF前提のため、成功すれば onAuthStateChange 経由でログイン状態になる
      signUp: async (email, password) => {
        const { data, error } = await supabase.auth.signUp({ email, password })
        if (error) throw new Error(toAuthErrorMessage(error))
        // 確認メールONの設定だと session が返らず、ログイン状態にならない
        return { needsEmailConfirmation: data.session === null }
      },
      signIn: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw new Error(toAuthErrorMessage(error))
      },
      signOut: async () => {
        const { error } = await supabase.auth.signOut()
        if (error) throw new Error('ログアウトに失敗しました。もう一度お試しください')
      },
    }),
    [session, isLoading],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth は AuthProvider の内側で使用してください')
  return context
}
