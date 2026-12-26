import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))

import { FunctionsHttpError } from '@supabase/supabase-js'
import { invokeErrorMessage, parseAnalysisResponse } from './scoreImageAnalysis'

describe('parseAnalysisResponse', () => {
  it('returns all fields for a fully readable response', () => {
    expect(
      parseAnalysisResponse({ scoringMode: 'dam_ai', songTitle: ' 曲A ', rawScore: 93.457 }),
    ).toEqual({ scoringMode: 'dam_ai', isSpecialMode: false, songTitle: '曲A', rawScore: 93.457 })
  })

  it('marks unsupported modes as special with no scoring mode', () => {
    const result = parseAnalysisResponse({ scoringMode: 'unsupported', songTitle: null, rawScore: null })
    expect(result).toMatchObject({ scoringMode: null, isSpecialMode: true })
  })

  it('returns null scoring mode for unknown mode ids', () => {
    const result = parseAnalysisResponse({ scoringMode: 'dam_night', songTitle: null, rawScore: null })
    expect(result).toMatchObject({ scoringMode: null, isSpecialMode: false })
  })

  it.each([-0.001, 100.001, Number.NaN, '93.5'])('drops out-of-range or non-numeric score %s', (rawScore) => {
    expect(parseAnalysisResponse({ scoringMode: 'dam_ai', songTitle: 'a', rawScore }).rawScore).toBeNull()
  })

  it.each([0, 100])('keeps boundary score %s', (rawScore) => {
    expect(parseAnalysisResponse({ scoringMode: 'dam_ai', songTitle: 'a', rawScore }).rawScore).toBe(rawScore)
  })

  it('rounds the score to three decimals', () => {
    expect(parseAnalysisResponse({ scoringMode: 'dam_ai', songTitle: 'a', rawScore: 90.12345 }).rawScore).toBe(90.123)
  })

  it('treats a blank song title as null', () => {
    expect(parseAnalysisResponse({ scoringMode: 'dam_ai', songTitle: '   ', rawScore: 90 }).songTitle).toBeNull()
  })

  it('truncates a song title longer than 100 characters', () => {
    const songTitle = 'あ'.repeat(101)
    expect(parseAnalysisResponse({ scoringMode: 'dam_ai', songTitle, rawScore: 90 }).songTitle).toHaveLength(100)
  })

  it('throws a specific error for a non-object response', () => {
    expect(() => parseAnalysisResponse(null)).toThrow('読み取り結果の形式が正しくありません')
  })
})

describe('invokeErrorMessage', () => {
  const networkMessage = '写真の読み取りに失敗しました。通信状況を確認して再試行してください'

  it('shows the message returned by the function, such as the daily limit', async () => {
    const response = new Response(JSON.stringify({ error: '今日の写真読み取りの上限（50回）に達しました。' }), { status: 429 })
    expect(await invokeErrorMessage(new FunctionsHttpError(response))).toBe('今日の写真読み取りの上限（50回）に達しました。')
  })

  it('falls back to the network message when the body is not JSON', async () => {
    expect(await invokeErrorMessage(new FunctionsHttpError(new Response('<html>', { status: 502 })))).toBe(networkMessage)
  })

  it('falls back to the network message when the body has no error text', async () => {
    expect(await invokeErrorMessage(new FunctionsHttpError(new Response('{}', { status: 500 })))).toBe(networkMessage)
  })

  it('falls back to the network message for a fetch failure', async () => {
    expect(await invokeErrorMessage(new TypeError('Failed to fetch'))).toBe(networkMessage)
  })

  it('truncates an overly long message', async () => {
    const response = new Response(JSON.stringify({ error: 'あ'.repeat(300) }), { status: 400 })
    expect(await invokeErrorMessage(new FunctionsHttpError(response))).toHaveLength(200)
  })
})
