import { AuthForm, AuthLink } from '@/components/layout/AuthForm'
import { useAuth } from '@/lib/auth'

export function Login() {
  const { signIn } = useAuth()
  return (
    <AuthForm
      title="ログイン"
      submitLabel="ログイン"
      submittingLabel="ログイン中…"
      passwordAutoComplete="current-password"
      onSubmit={signIn}
      footer={
        <>
          アカウントがない場合は <AuthLink to="/signup">新規登録</AuthLink>
        </>
      }
    />
  )
}
