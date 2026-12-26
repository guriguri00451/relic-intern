// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { songPath } from '@/components/history/historyData'
import type { ScoreRow, SessionRow } from '@/lib/database.types'

const mocks = vi.hoisted(() => ({ listSessions: vi.fn(), listScores: vi.fn() }))
vi.mock('@/lib/repository', () => ({ repository: mocks }))

import { SongDetail } from './SongDetail'

const sessions: SessionRow[] = [
  { id: 's1', user_id: 'u', brand: 'dam', scoring_mode: 'dam_ai', machine_model: null, store_name: null, started_at: '2026-01-01T10:00:00Z', ended_at: null },
]
const scoreOf = (title: string): ScoreRow => ({
  id: `id-${title}`, user_id: 'u', session_id: 's1', song_title: title, raw_score: 90, sung_at: '2026-01-01T10:05:00Z',
})

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/songs/:songTitle" element={<SongDetail />} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  mocks.listSessions.mockResolvedValue(sessions)
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('SongDetail', () => {
  it.each(['100%', '50%25', 'a/b', 'what?', 'C#', 'two words', '夜に駆ける'])(
    'shows the records of "%s" reached via songPath',
    async (title) => {
      mocks.listScores.mockResolvedValue([scoreOf(title)])
      renderAt(songPath(title))
      expect(await screen.findByText('1回')).toBeTruthy()
    },
  )

  it('shows the empty message for a song without records', async () => {
    mocks.listScores.mockResolvedValue([scoreOf('Other')])
    renderAt(songPath('Nothing'))
    expect(await screen.findByText('この曲の記録がありません')).toBeTruthy()
  })

  it('shows the repository error message on load failure', async () => {
    mocks.listScores.mockRejectedValue(new Error('記録一覧の取得に失敗しました'))
    renderAt(songPath('Lemon'))
    expect((await screen.findByRole('alert')).textContent).toBe('記録一覧の取得に失敗しました')
  })
})
