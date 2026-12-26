// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScoreRow, SessionRow } from '@/lib/database.types'

const mocks = vi.hoisted(() => ({
  listSessions: vi.fn(),
  listScores: vi.fn(),
  deleteScore: vi.fn(),
}))
vi.mock('@/lib/repository', () => ({ repository: mocks }))

import { History } from './History'
import { SongDetail } from './SongDetail'
import { Route, Routes } from 'react-router'

const sessions: SessionRow[] = [
  { id: 's1', user_id: 'u', brand: 'dam', scoring_mode: 'dam_ai', machine_model: null, store_name: 'A店', started_at: '2026-01-01T10:00:00Z', ended_at: null },
]
const scores: ScoreRow[] = [
  { id: 'a', user_id: 'u', session_id: 's1', song_title: 'Lemon', raw_score: 93.457, sung_at: '2026-01-01T10:05:00Z' },
  { id: 'b', user_id: 'u', session_id: 's1', song_title: 'Idol', raw_score: 88, sung_at: '2026-01-01T10:10:00Z' },
]

function renderHistory() {
  return render(<MemoryRouter><History /></MemoryRouter>)
}

beforeEach(() => {
  mocks.listSessions.mockResolvedValue(sessions)
  mocks.listScores.mockResolvedValue(scores)
  mocks.deleteScore.mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

describe('History', () => {
  it('shows records with raw score rounded to 2 decimals', async () => {
    renderHistory()
    // 補正が 0 のとき実質と素点が同じ値になるため複数ヒットする
    expect((await screen.findAllByText('93.46')).length).toBeGreaterThan(0)
  })

  it('shows the empty message when the filter matches nothing', async () => {
    renderHistory()
    await screen.findByText('Lemon')
    fireEvent.change(screen.getByLabelText('曲名で絞り込み'), { target: { value: 'zzz' } })
    expect(screen.getByText('該当する記録がありません')).toBeTruthy()
  })

  it('shows the repository error message on load failure', async () => {
    mocks.listScores.mockRejectedValue(new Error('記録一覧の取得に失敗しました'))
    renderHistory()
    expect((await screen.findByRole('alert')).textContent).toBe('記録一覧の取得に失敗しました')
  })

  it('deletes after confirmation and reloads', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    renderHistory()
    fireEvent.click(await screen.findByLabelText('Lemonの記録を削除'))
    await waitFor(() => expect(mocks.deleteScore).toHaveBeenCalledWith('a'))
    await waitFor(() => expect(mocks.listScores).toHaveBeenCalledTimes(2))
  })

  it('does not delete when confirmation is cancelled', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false))
    renderHistory()
    fireEvent.click(await screen.findByLabelText('Lemonの記録を削除'))
    expect(mocks.deleteScore).not.toHaveBeenCalled()
  })

  it('shows the delete error message on failure', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    mocks.deleteScore.mockRejectedValue(new Error('削除対象の記録が見つかりません'))
    renderHistory()
    fireEvent.click(await screen.findByLabelText('Lemonの記録を削除'))
    expect((await screen.findByRole('alert')).textContent).toBe('削除対象の記録が見つかりません')
  })
})

describe('SongDetail', () => {
  function renderSong(path: string) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/songs/:songTitle" element={<SongDetail />} /></Routes>
      </MemoryRouter>,
    )
  }

  it('shows stats for an existing song', async () => {
    renderSong('/songs/Lemon')
    expect(await screen.findByText('1回')).toBeTruthy()
  })

  it('shows the empty message for a song without records', async () => {
    renderSong('/songs/Nothing')
    expect(await screen.findByText('この曲の記録がありません')).toBeTruthy()
  })

  it('shows not-found for a malformed URL without crashing', () => {
    renderSong('/songs/%E0%A4%A')
    expect(screen.getByText('曲が見つかりません')).toBeTruthy()
  })
})
