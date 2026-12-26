import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth'

type AuthFormProps = {
  title: string
  submitLabel: string
  submittingLabel: string
  passwordAutoComplete: 'current-password' | 'new-password'
  // 文字列を返すと、エラーではなく案内として画面に表示する
  onSubmit: (email: string, password: string) => Promise<string | void>
  footer: ReactNode
}

export function AuthForm({
  title,
  submitLabel,
  submittingLabel,
  passwordAutoComplete,
  onSubmit,
  footer,
}: AuthFormProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`パスワードは${MIN_PASSWORD_LENGTH}文字以上で入力してください`)
      return
    }
    setErrorMessage(null)
    setNoticeMessage(null)
    setIsSubmitting(true)
    try {
      const notice = await onSubmit(email, password)
      setNoticeMessage(typeof notice === 'string' ? notice : null)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '認証に失敗しました')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <BrandPanel />
      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-4">
            <div className="flex items-center gap-2 lg:hidden">
              <img src="/logo-mark.png" alt="" className="size-9" />
              <span className="font-bold tracking-tight">カラオケTimes!</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          </div>
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">メールアドレス</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                disabled={isSubmitting}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-12"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">パスワード（{MIN_PASSWORD_LENGTH}文字以上）</Label>
              <Input
                id="password"
                type="password"
                autoComplete={passwordAutoComplete}
                required
                disabled={isSubmitting}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-12"
              />
            </div>
            {errorMessage && (
              <p role="alert" className="rounded-xl bg-destructive/8 p-3 text-sm text-destructive">
                {errorMessage}
              </p>
            )}
            {noticeMessage && (
              <p role="status" className="rounded-xl bg-muted p-3 text-sm">
                {noticeMessage}
              </p>
            )}
            <Button type="submit" size="lg" className="h-13 rounded-2xl" disabled={isSubmitting}>
              {isSubmitting ? submittingLabel : submitLabel}
            </Button>
          </form>
          <p className="text-center text-sm text-muted-foreground">{footer}</p>
        </div>
      </div>
    </main>
  )
}

// PC だけに出すブランド面。ロゴの「上向きの折れ線」をそのまま大きく敷いて、記録アプリであることを伝える
function BrandPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
      <div className="flex items-center gap-2">
        <span className="flex size-10 items-center justify-center rounded-xl bg-white">
          <img src="/logo-mark.png" alt="" className="size-8" />
        </span>
        <span className="text-lg font-bold tracking-tight">カラオケTimes!</span>
      </div>
      <svg aria-hidden viewBox="0 0 400 220" className="absolute inset-x-0 top-1/2 w-full -translate-y-1/2 text-white">
        <polyline points="0,170 40,120 75,160 110,100 150,150 190,90 230,130 270,80 310,120 350,70 400,100" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="5" strokeLinejoin="round" />
        <path d="M0 190 C 70 190, 110 110, 180 125 S 300 150, 350 60" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
        <circle cx="352" cy="58" r="11" fill="var(--primary)" stroke="currentColor" strokeWidth="6" />
      </svg>
      <p className="relative max-w-sm text-2xl leading-snug font-bold tracking-tight [word-break:auto-phrase]">
        その日の機種と調子を差し引いて、本当の実力の推移を残す。
      </p>
    </div>
  )
}

export function AuthLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-primary underline underline-offset-4">
      {children}
    </Link>
  )
}
