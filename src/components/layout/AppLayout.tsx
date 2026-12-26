import { History, LayoutDashboard, LogOut } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { to: '/', label: 'ダッシュボード', icon: LayoutDashboard, end: true },
  { to: '/history', label: '履歴', icon: History, end: false },
]

export function AppLayout() {
  const { signOut } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)

  async function handleSignOut() {
    setLogoutError(null)
    try {
      await signOut()
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'ログアウトに失敗しました')
    }
  }

  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
          <span className="font-semibold">カラオケTimes!</span>
          <nav aria-label="メインナビゲーション" className="ml-4 hidden gap-1 lg:flex">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground',
                    isActive && 'bg-muted font-medium text-foreground',
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={handleSignOut}>
            <LogOut />
            ログアウト
          </Button>
        </div>
        {logoutError && (
          <p role="alert" className="bg-destructive/10 px-4 py-2 text-center text-sm text-destructive">
            {logoutError}
          </p>
        )}
      </header>

      {/* モバイルは下部タブの高さ分だけ余白を確保 */}
      <main className="mx-auto max-w-5xl px-4 py-6 pb-24 lg:pb-6">
        <Outlet />
      </main>

      <nav
        aria-label="メインナビゲーション"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-2 border-t bg-background lg:hidden"
      >
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-0.5 py-2 text-xs text-muted-foreground',
                isActive && 'font-medium text-primary',
              )
            }
          >
            <Icon className="size-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
