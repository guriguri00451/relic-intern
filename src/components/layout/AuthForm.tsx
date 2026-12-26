import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>カラオケTimes!</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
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
              />
            </div>
            {errorMessage && (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage}
              </p>
            )}
            {noticeMessage && (
              <p role="status" className="text-sm">
                {noticeMessage}
              </p>
            )}
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? submittingLabel : submitLabel}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">{footer}</p>
        </CardContent>
      </Card>
    </main>
  )
}

export function AuthLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-primary underline underline-offset-4">
      {children}
    </Link>
  )
}
