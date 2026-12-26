import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/lib/auth'

function LoadingScreen() {
  return (
    <div role="status" aria-label="読み込み中" className="flex min-h-svh items-center justify-center">
      <div className="size-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  )
}

export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const { session, isLoading } = useAuth()
  if (isLoading) return <LoadingScreen />
  if (!session) return <Navigate to="/login" replace />
  return children ?? <Outlet />
}

// ログイン済みユーザーが /login /signup に来たらトップへ戻す
export function PublicOnlyRoute({ children }: { children?: ReactNode }) {
  const { session, isLoading } = useAuth()
  if (isLoading) return <LoadingScreen />
  if (session) return <Navigate to="/" replace />
  return children ?? <Outlet />
}
