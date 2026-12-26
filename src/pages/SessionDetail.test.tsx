// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScoreRow, SessionRow } from '@/lib/database.types'

vi.mock('@/lib/repository', () => ({
  repository: {
    getSession: vi.fn(),
    listSessions: vi.fn(),
    listScores: vi.fn(),
    addScore: vi.fn(),
    endSession: vi.fn(),
  },
}))

vi.mock('@/lib/scoreImageAnalysis', () => ({ analyzeScoreImage: vi.fn() }))

import { repository } from '@/lib/repository'
import { analyzeScoreImage } from '@/lib/scoreImageAnalysis'
import { SessionDetail } from './SessionDetail'

const repo = vi.mocked(repository)
const analyze = vi.mocked(analyzeScoreImage)

const ongoing: SessionRow = {
  id: 's1',
  user_id: 'u',
  brand: 'dam',
  scoring_mode: 'dam_ai',
  machine_model: null,
  store_name: '渋谷店',
  started_at: '2026-01-02T00:00:00Z',
  ended_at: null,
}

function scoreRow(id: string, songTitle: string, rawScore: number, sessionId = 's1'): ScoreRow {
  return {
    id,
    user_id: 'u',
    session_id: sessionId,
    song_title: songTitle,
    raw_score: rawScore,
    sung_at: '2026-01-02T00:10:00Z',
  }
}

async function renderPage(state?: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/sessions/s1', state }]}>
      <Routes>
        <Route path="/sessions/:id" element={<SessionDetail />} />
      </Routes>
    </MemoryRouter>,
  )
  await act(async () => {})
}

beforeEach(() => {
  Object.values(repo).forEach((fn) => fn.mockReset())
  repo.getSession.mockResolvedValue(ongoing)
  repo.listSessions.mockResolvedValue([ongoing])
  repo.listScores.mockResolvedValue([])
  analyze.mockReset()
})

async function choosePhoto() {
  await act(async () => {
    fireEvent.change(screen.getByLabelText('採点画面の写真'), {
      target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] },
    })
  })
}

function inputValue(label: string) {
  return (screen.getByLabelText(label) as HTMLInputElement).value
}

afterEach(cleanup)

describe('SessionDetail', () => {
  it('shows not-found for an unknown session id', async () => {
    repo.getSession.mockResolvedValue(null)
    await renderPage()
    expect(screen.getByText('来店が見つかりません')).toBeTruthy()
  })

  it('shows the repository error message when loading fails', async () => {
    repo.listScores.mockRejectedValue(new Error('記録一覧の取得に失敗しました'))
    await renderPage()
    expect(screen.getByRole('alert').textContent).toBe('記録一覧の取得に失敗しました')
  })

  it('shows the empty state for a session without scores', async () => {
    await renderPage()
    expect(screen.getByText('まだ記録がありません。')).toBeTruthy()
  })

  it('adds a score and lists it with raw and provisional values', async () => {
    repo.addScore.mockResolvedValue(scoreRow('c1', '曲A', 93.457))
    await renderPage()
    fireEvent.change(screen.getByLabelText('曲名'), { target: { value: '曲A' } })
    fireEvent.change(screen.getByLabelText('点数（0〜100）'), { target: { value: '93.457' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '追加' }))
    })

    expect(repo.addScore).toHaveBeenCalledWith({
      session_id: 's1',
      song_title: '曲A',
      raw_score: 93.457,
    })
    expect(screen.getByText('素点 93.46')).toBeTruthy()
    expect(screen.getByText('暫定 93.46')).toBeTruthy()
    expect(screen.getByRole('link', { name: '曲A' }).getAttribute('href')).toBe(
      `/songs/${encodeURIComponent('曲A')}`,
    )
  })

  it('rejects an out-of-range score without calling the repository', async () => {
    await renderPage()
    fireEvent.change(screen.getByLabelText('曲名'), { target: { value: '曲A' } })
    fireEvent.change(screen.getByLabelText('点数（0〜100）'), { target: { value: '101' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '追加' }))
    })
    expect(repo.addScore).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toBeTruthy()
  })

  it('ends the session after confirmation and shows the finished view', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    repo.endSession.mockResolvedValue({ ...ongoing, ended_at: '2026-01-02T01:00:00Z' })
    await renderPage()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '終了' }))
    })
    expect(repo.endSession).toHaveBeenCalledWith('s1')
    expect(screen.getByText('データ不足')).toBeTruthy()
    expect(screen.queryByLabelText('曲名')).toBeNull()
    expect(screen.getByRole('link', { name: 'ダッシュボードへ戻る' })).toBeTruthy()
  })

  it('does not end the session when the confirmation is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    await renderPage()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '終了' }))
    })
    expect(repo.endSession).not.toHaveBeenCalled()
  })

  it('shows the personal-best badge on an ended session', async () => {
    const ended = { ...ongoing, ended_at: '2026-01-02T01:00:00Z' }
    const past: SessionRow = { ...ongoing, id: 's0', started_at: '2026-01-01T00:00:00Z', ended_at: 'x' }
    repo.getSession.mockResolvedValue(ended)
    repo.listSessions.mockResolvedValue([ended, past])
    repo.listScores.mockResolvedValue([scoreRow('c0', '曲A', 80, 's0'), scoreRow('c1', '曲A', 90)])
    await renderPage()
    expect(screen.getByText('補正込みで自己ベスト更新！')).toBeTruthy()
  })

  it('prefills the form with the first song passed from the new-session page', async () => {
    await renderPage({ songTitle: '曲A', rawScore: 93.457 })
    expect([inputValue('曲名'), inputValue('点数（0〜100）')]).toEqual(['曲A', '93.457'])
  })

  it('fills song title and score from a photo', async () => {
    analyze.mockResolvedValue({ scoringMode: 'dam_ai', isSpecialMode: false, songTitle: '曲B', rawScore: 88.5 })
    await renderPage()
    await choosePhoto()
    expect([inputValue('曲名'), inputValue('点数（0〜100）')]).toEqual(['曲B', '88.5'])
  })

  it('warns when the photo shows a different scoring mode than the session', async () => {
    analyze.mockResolvedValue({ scoringMode: 'dam_dx_g', isSpecialMode: false, songTitle: '曲B', rawScore: 88.5 })
    await renderPage()
    await choosePhoto()
    expect(screen.getByText(/写真の採点モード（精密採点DX-G）がこの来店のモードと違います/)).toBeTruthy()
  })

  it('asks for manual input when the score could not be read', async () => {
    analyze.mockResolvedValue({ scoringMode: 'dam_ai', isSpecialMode: false, songTitle: '曲B', rawScore: null })
    await renderPage()
    await choosePhoto()
    expect(screen.getByText('点数を読み取れませんでした。入力してください。')).toBeTruthy()
  })

  it('shows the analysis error when reading the photo fails', async () => {
    analyze.mockRejectedValue(new Error('写真の読み取りに失敗しました'))
    await renderPage()
    await choosePhoto()
    expect(screen.getByRole('alert').textContent).toBe('写真の読み取りに失敗しました')
  })
})
