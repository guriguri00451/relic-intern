// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/lib/repository'
import { Dashboard } from './Dashboard'

// repository.ts は supabase.ts を import し、.env が無いと throw するためモジュールごと差し替える
vi.mock('@/lib/repository', () => ({
  repository: { listSessions: vi.fn(), listScores: vi.fn() },
}))

// jsdom には ResizeObserver が無く、Recharts の ChartContainer が必要とする
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)

const session = {
  id: 's1', user_id: 'u', brand: 'dam', scoring_mode: 'dam_ai', store_name: null,
  started_at: '2026-01-01T00:00:00Z', ended_at: null,
}
const score = (id: string, title: string, raw: number) => ({
  id, user_id: 'u', session_id: 's1', song_title: title, raw_score: raw, sung_at: '2026-01-01T01:00:00Z',
})

function renderDashboard() {
  return render(<MemoryRouter><Dashboard /></MemoryRouter>)
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Dashboard', () => {
  it('shows loading state first', () => {
    vi.mocked(repository.listSessions).mockReturnValue(new Promise(() => {}))
    vi.mocked(repository.listScores).mockReturnValue(new Promise(() => {}))
    renderDashboard()
    expect(screen.getByRole('status').textContent).toContain('読み込み中')
  })

  it('shows the repository error message', async () => {
    vi.mocked(repository.listSessions).mockRejectedValue(new Error('来店一覧の取得に失敗しました'))
    vi.mocked(repository.listScores).mockResolvedValue([])
    renderDashboard()
    expect((await screen.findByRole('alert')).textContent).toBe('来店一覧の取得に失敗しました')
  })

  it('shows the empty state with a start button when there are no scores', async () => {
    vi.mocked(repository.listSessions).mockResolvedValue([])
    vi.mocked(repository.listScores).mockResolvedValue([])
    renderDashboard()
    expect(await screen.findByText('最初の来店を記録しよう')).toBeTruthy()
    expect(screen.getByRole('link', { name: '来店を始める' }).getAttribute('href')).toBe('/sessions/new')
  })

  it('shows personal bests linked to song pages and a link to the latest session', async () => {
    vi.mocked(repository.listSessions).mockResolvedValue([session] as never)
    vi.mocked(repository.listScores).mockResolvedValue([score('c1', 'A B', 91.234)] as never)
    renderDashboard()
    const songLink = await screen.findByRole('link', { name: 'A B' })
    expect(songLink.getAttribute('href')).toBe('/songs/A%20B')
    expect(screen.getByText('91.23')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'この来店を見る' }).getAttribute('href')).toBe('/sessions/s1')
    expect(screen.getByText('データ不足')).toBeTruthy()
  })
})
