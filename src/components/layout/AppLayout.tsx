import { History, LayoutDashboard, LogOut, Mic } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { to: '/', label: 'ダッシュボード', icon: LayoutDashboard, end: true },
  { to: '/history', label: '履歴', icon: History, end: false },
]

const START_SESSION_PATH = '/sessions/new'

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
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
          <Link to="/" className="flex items-center gap-2 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <img src="/logo-mark.png" alt="" className="size-8" />
            <span className="font-bold tracking-tight">カラオケTimes!</span>
          </Link>
          <nav aria-label="メインナビゲーション" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'rounded-full px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground',
                    isActive && 'bg-muted font-medium text-foreground',
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <Button variant="ghost" size="sm" className="ml-auto text-muted-foreground" onClick={handleSignOut}>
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

      {/* モバイルは下部タブ（＋iPhone のホームバー）の高さ分だけ余白を確保 */}
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pt-10 lg:pb-16">
        <Outlet />
      </main>

      {/* 店内で片手操作する前提なので、来店開始を親指の届く中央に置く */}
      <nav
        aria-label="メインナビゲーション"
        className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-3 items-center">
          <MobileTab item={NAV_ITEMS[0]} />
          <NavLink
            to={START_SESSION_PATH}
            aria-label="来店を始める"
            className={({ isActive }) =>
              cn(
                'mx-auto -mt-7 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_20px_-6px_rgb(46_91_255/0.6)] ring-4 ring-background transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-ring/50',
                isActive && 'bg-foreground shadow-none',
              )
            }
          >
            <Mic className="size-6" aria-hidden />
          </NavLink>
          <MobileTab item={NAV_ITEMS[1]} />
        </div>
      </nav>
    </div>
  )
}

function MobileTab({ item: { to, label, icon: Icon, end } }: { item: (typeof NAV_ITEMS)[number] }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex h-full flex-col items-center justify-center gap-1 text-[0.6875rem] text-muted-foreground',
          isActive && 'font-semibold text-primary',
        )
      }
    >
      <Icon className="size-5" aria-hidden />
      {label}
    </NavLink>
  )
}
