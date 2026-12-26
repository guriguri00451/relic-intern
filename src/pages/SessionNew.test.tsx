// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/repository', () => ({ repository: { createSession: vi.fn() } }))

import { repository } from '@/lib/repository'
import { SessionNew } from './SessionNew'

const createSession = vi.mocked(repository.createSession)

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/sessions/new']}>
      <Routes>
        <Route path="/sessions/new" element={<SessionNew />} />
        <Route path="/sessions/:id" element={<p>detail page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function selectImage(name: string) {
  const input = screen.getByLabelText('採点画面の写真')
  fireEvent.change(input, { target: { files: [new File(['x'], name, { type: 'image/png' })] } })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })
}

function startButton() {
  return screen.getByRole('button', { name: '来店を開始' }) as HTMLButtonElement
}

beforeEach(() => {
  vi.useFakeTimers()
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
  createSession.mockReset()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('SessionNew', () => {
  it('disables the start button before an image is chosen', () => {
    renderPage()
    expect(startButton().disabled).toBe(true)
  })

  it('shows the detecting state while detection is running', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('採点画面の写真'), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    })
    expect(screen.getByText('判定中…')).toBeTruthy()
  })

  it('enables start after detection and creates a session then navigates', async () => {
    createSession.mockResolvedValue({ id: 'new-id' } as never)
    renderPage()
    await selectImage('a.png')
    expect(startButton().disabled).toBe(false)

    fireEvent.change(screen.getByLabelText('店舗名（任意）'), { target: { value: ' 渋谷店 ' } })
    await act(async () => {
      fireEvent.click(startButton())
    })

    expect(createSession).toHaveBeenCalledTimes(1)
    expect(createSession.mock.calls[0][0]).toMatchObject({ store_name: ' 渋谷店 ' })
    expect(screen.getByText('detail page')).toBeTruthy()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it('blocks start for a special mode until the mode is corrected', async () => {
    renderPage()
    await selectImage('special.png')
    expect(screen.getByText(/補正対象外のモードです/)).toBeTruthy()
    expect(startButton().disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('採点モード'), { target: { value: 'dam_ai' } })
    expect(screen.queryByText(/補正対象外のモードです/)).toBeNull()
    expect(startButton().disabled).toBe(false)
  })

  it('shows the repository error when starting fails', async () => {
    createSession.mockRejectedValue(new Error('来店の開始に失敗しました'))
    renderPage()
    await selectImage('a.png')
    await act(async () => {
      fireEvent.click(startButton())
    })
    expect(screen.getByRole('alert').textContent).toBe('来店の開始に失敗しました')
    expect(startButton().disabled).toBe(false)
  })
})
