// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from '@/lib/auth'
import { ProtectedRoute, PublicOnlyRoute } from './ProtectedRoute'

// auth.tsx は supabase.ts を import し、.env が無いと throw するためモジュールごと差し替える
vi.mock('@/lib/auth', () => ({ useAuth: vi.fn() }))

function setAuth(state: { session: object | null; isLoading: boolean }) {
  vi.mocked(useAuth).mockReturnValue(state as unknown as ReturnType<typeof useAuth>)
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<PublicOnlyRoute><p>login page</p></PublicOnlyRoute>} />
        <Route path="/" element={<ProtectedRoute><p>secret</p></ProtectedRoute>} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('ProtectedRoute', () => {
  it('redirects to /login when not logged in', () => {
    setAuth({ session: null, isLoading: false })
    renderAt('/')
    expect(screen.getByText('login page')).toBeTruthy()
  })

  it('renders children when logged in', () => {
    setAuth({ session: {}, isLoading: false })
    renderAt('/')
    expect(screen.getByText('secret')).toBeTruthy()
  })

  it('shows a spinner and neither children nor login while loading', () => {
    setAuth({ session: null, isLoading: true })
    renderAt('/')
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.queryByText('secret')).toBeNull()
    expect(screen.queryByText('login page')).toBeNull()
  })
})

describe('PublicOnlyRoute', () => {
  it('redirects to / when logged in', () => {
    setAuth({ session: {}, isLoading: false })
    renderAt('/login')
    expect(screen.getByText('secret')).toBeTruthy()
  })
})
