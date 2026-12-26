import { AuthForm, AuthLink } from '@/components/layout/AuthForm'
import { useAuth } from '@/lib/auth'

export function Signup() {
  const { signUp } = useAuth()
  return (
    <AuthForm
      title="新規登録"
      submitLabel="登録する"
      submittingLabel="登録中…"
      passwordAutoComplete="new-password"
      onSubmit={async (email, password) => {
        const { needsEmailConfirmation } = await signUp(email, password)
        if (needsEmailConfirmation) {
          return '確認メールを送信しました。メール内のリンクを開いてからログインしてください'
        }
      }}
      footer={
        <>
          登録済みの場合は <AuthLink to="/login">ログイン</AuthLink>
        </>
      }
    />
  )
}
