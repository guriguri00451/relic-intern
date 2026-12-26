// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/repository', () => ({ repository: { createSession: vi.fn() } }))
vi.mock('@/lib/scoreImageAnalysis', () => ({ analyzeScoreImage: vi.fn() }))

import { repository } from '@/lib/repository'
import { analyzeScoreImage, type ScoreImageAnalysis } from '@/lib/scoreImageAnalysis'
import { SessionNew } from './SessionNew'

const createSession = vi.mocked(repository.createSession)
const analyze = vi.mocked(analyzeScoreImage)

const readable: ScoreImageAnalysis = {
  scoringMode: 'dam_ai',
  isSpecialMode: false,
  songTitle: '曲A',
  rawScore: 93.457,
}

function DetailStub() {
  return <p>detail page {JSON.stringify(useLocation().state)}</p>
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/sessions/new']}>
      <Routes>
        <Route path="/sessions/new" element={<SessionNew />} />
        <Route path="/sessions/:id" element={<DetailStub />} />
      </Routes>
    </MemoryRouter>,
  )
}

async function selectImage() {
  const input = screen.getByLabelText('採点画面の写真')
  await act(async () => {
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } })
  })
}

function startButton() {
  return screen.getByRole('button', { name: '来店を開始' }) as HTMLButtonElement
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
  createSession.mockReset()
  analyze.mockReset()
  analyze.mockResolvedValue(readable)
})

afterEach(cleanup)

describe('SessionNew', () => {
  it('disables the start button before an image is chosen', () => {
    renderPage()
    expect(startButton().disabled).toBe(true)
  })

  it('shows the detecting state while detection is running', () => {
    analyze.mockReturnValue(new Promise(() => {}))
    renderPage()
    fireEvent.change(screen.getByLabelText('採点画面の写真'), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    })
    expect(screen.getByText('判定中…')).toBeTruthy()
  })

  it('enables start after detection and creates a session then navigates', async () => {
    createSession.mockResolvedValue({ id: 'new-id' } as never)
    renderPage()
    await selectImage()
    expect(startButton().disabled).toBe(false)

    fireEvent.change(screen.getByLabelText('店舗名（任意）'), { target: { value: ' 渋谷店 ' } })
    await act(async () => {
      fireEvent.click(startButton())
    })

    expect(createSession).toHaveBeenCalledTimes(1)
    expect(createSession.mock.calls[0][0]).toMatchObject({ store_name: ' 渋谷店 ' })
    expect(screen.getByText(/detail page/).textContent).toBe(
      `detail page ${JSON.stringify({ songTitle: '曲A', rawScore: 93.457 })}`,
    )
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it('blocks start for a special mode until the mode is corrected', async () => {
    analyze.mockResolvedValue({ ...readable, scoringMode: null, isSpecialMode: true })
    renderPage()
    await selectImage()
    expect(screen.getByText(/補正対象外のモードです/)).toBeTruthy()
    expect(startButton().disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('採点モード'), { target: { value: 'dam_ai' } })
    expect(screen.queryByText(/補正対象外のモードです/)).toBeNull()
    expect(startButton().disabled).toBe(false)
  })

  it('shows the repository error when starting fails', async () => {
    createSession.mockRejectedValue(new Error('来店の開始に失敗しました'))
    renderPage()
    await selectImage()
    await act(async () => {
      fireEvent.click(startButton())
    })
    expect(screen.getByRole('alert').textContent).toBe('来店の開始に失敗しました')
    expect(startButton().disabled).toBe(false)
  })

  it('asks for manual selection when the mode could not be read', async () => {
    analyze.mockResolvedValue({ ...readable, scoringMode: null })
    renderPage()
    await selectImage()
    expect(screen.getByText('採点モードを読み取れませんでした。下で選んでください。')).toBeTruthy()
    expect(startButton().disabled).toBe(true)
  })

  it('lets the user start manually after the analysis fails', async () => {
    analyze.mockRejectedValue(new Error('写真の読み取りに失敗しました'))
    renderPage()
    await selectImage()
    expect(screen.getByRole('alert').textContent).toContain('写真の読み取りに失敗しました')

    fireEvent.change(screen.getByLabelText('採点モード'), { target: { value: 'dam_ai' } })
    expect(startButton().disabled).toBe(false)
  })
})
