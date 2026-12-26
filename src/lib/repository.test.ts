import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

// 既定 export の生成時に環境変数チェックで落ちないよう supabase 本体は差し替える
vi.mock('./supabase', () => ({ supabase: {} }))

import { createRepository } from './repository'

type Result = { data?: unknown; error?: { message: string } | null }

// チェーン可能なクエリビルダのモック。await / single / maybeSingle のどれでも result を返す
// results を複数渡すと、クエリが確定するたびに順に消費する（最後の値は繰り返す）
function createMockClient(...results: Result[]) {
  const calls: Array<[string, unknown[]]> = []
  const queue = results.length > 0 ? [...results] : [{ data: null, error: null }]
  const next = () => {
    const result = queue.length > 1 ? queue.shift()! : queue[0]
    return { data: result.data ?? null, error: result.error ?? null }
  }
  const builder: Record<string, unknown> = {}
  for (const method of ['insert', 'update', 'delete', 'select', 'eq', 'is', 'order']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args])
      return builder
    }
  }
  builder.single = () => Promise.resolve(next())
  builder.maybeSingle = () => Promise.resolve(next())
  builder.then = (resolve: (value: unknown) => unknown) => Promise.resolve(next()).then(resolve)
  const from = vi.fn((table: string) => {
    calls.push(['from', [table]])
    return builder
  })
  return { client: { from } as unknown as SupabaseClient, from, calls }
}

const dbError = { message: 'boom' }

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})
const findCall = (calls: Array<[string, unknown[]]>, name: string) =>
  calls.find(([method]) => method === name)

describe('createSession', () => {
  it('inserts into sessions and returns the created row', async () => {
    const row = { id: 's1' }
    const { client, from, calls } = createMockClient({ data: row })
    const input = { brand: 'dam' as const, scoring_mode: 'ai' }
    const result = await createRepository(client).createSession(input)
    expect(from).toHaveBeenCalledWith('sessions')
    expect(findCall(calls, 'insert')?.[1]).toEqual([input])
    expect(result).toBe(row)
  })

  it('throws a specific message when the insert fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(
      createRepository(client).createSession({ brand: 'dam', scoring_mode: 'ai' }),
    ).rejects.toThrow('来店の開始に失敗しました')
  })
})

describe('endSession', () => {
  it('updates only ended_at, and only for rows not yet ended', async () => {
    const ended = { id: 's1', ended_at: '2026-01-01T00:00:00Z' }
    const { client, from, calls } = createMockClient({ data: ended })
    const result = await createRepository(client).endSession('s1')
    expect(from).toHaveBeenCalledWith('sessions')
    const payload = findCall(calls, 'update')?.[1][0] as Record<string, unknown>
    expect(Object.keys(payload)).toEqual(['ended_at'])
    expect(findCall(calls, 'eq')?.[1]).toEqual(['id', 's1'])
    expect(findCall(calls, 'is')?.[1]).toEqual(['ended_at', null])
    expect(result).toBe(ended)
  })

  it('returns the existing row unchanged when the session was already ended', async () => {
    const existing = { id: 's1', ended_at: '2026-01-01T00:00:00Z' }
    const { client } = createMockClient({ data: null }, { data: existing })
    expect(await createRepository(client).endSession('s1')).toBe(existing)
  })

  it('throws a not-found message when the session does not exist', async () => {
    const { client } = createMockClient({ data: null }, { data: null })
    await expect(createRepository(client).endSession('missing')).rejects.toThrow(
      '来店が見つかりません',
    )
  })

  it('throws a specific message when the update fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).endSession('s1')).rejects.toThrow(
      '来店の終了に失敗しました',
    )
  })
})

describe('getSession', () => {
  it('returns the row when found', async () => {
    const row = { id: 's1' }
    const { client } = createMockClient({ data: row })
    expect(await createRepository(client).getSession('s1')).toBe(row)
  })

  it('returns null when no row matches', async () => {
    const { client } = createMockClient({ data: null })
    expect(await createRepository(client).getSession('missing')).toBeNull()
  })

  it('throws on errors other than not-found', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).getSession('s1')).rejects.toThrow(
      '来店の取得に失敗しました',
    )
  })
})

describe('listSessions', () => {
  it('orders sessions by started_at descending', async () => {
    const { client, from, calls } = createMockClient({ data: [{ id: 's1' }] })
    const result = await createRepository(client).listSessions()
    expect(from).toHaveBeenCalledWith('sessions')
    expect(findCall(calls, 'order')?.[1]).toEqual(['started_at', { ascending: false }])
    expect(result).toEqual([{ id: 's1' }])
  })

  it('throws a specific message when the query fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).listSessions()).rejects.toThrow(
      '来店一覧の取得に失敗しました',
    )
  })
})

describe('addScore', () => {
  const base = { session_id: 's1', song_title: '曲', raw_score: 90 }

  it('inserts into scores with a trimmed title', async () => {
    const { client, from, calls } = createMockClient({ data: { id: 'c1' } })
    await createRepository(client).addScore({ ...base, song_title: '  曲  ' })
    expect(from).toHaveBeenCalledWith('scores')
    expect(findCall(calls, 'insert')?.[1]).toEqual([base])
  })

  it('throws a specific message when the insert fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).addScore(base)).rejects.toThrow(
      '記録の追加に失敗しました',
    )
  })

  it.each([0, 100])('accepts raw_score %s', async (rawScore) => {
    const { client } = createMockClient({ data: { id: 'c1' } })
    await expect(
      createRepository(client).addScore({ ...base, raw_score: rawScore }),
    ).resolves.toBeDefined()
  })

  it.each([-0.001, 100.001, Number.NaN, Infinity])(
    'rejects raw_score %s without calling the DB',
    async (rawScore) => {
      const { client, from } = createMockClient()
      await expect(
        createRepository(client).addScore({ ...base, raw_score: rawScore }),
      ).rejects.toThrow('素点')
      expect(from).not.toHaveBeenCalled()
    },
  )

  it('accepts a 100-character title', async () => {
    const { client } = createMockClient({ data: { id: 'c1' } })
    await expect(
      createRepository(client).addScore({ ...base, song_title: 'あ'.repeat(100) }),
    ).resolves.toBeDefined()
  })

  it.each(['', '   ', 'あ'.repeat(101)])(
    'rejects invalid title %j without calling the DB',
    async (title) => {
      const { client, from } = createMockClient()
      await expect(
        createRepository(client).addScore({ ...base, song_title: title }),
      ).rejects.toThrow('曲名')
      expect(from).not.toHaveBeenCalled()
    },
  )
})

describe('listScores', () => {
  it('orders scores by sung_at ascending', async () => {
    const { client, from, calls } = createMockClient({ data: [{ id: 'c1' }] })
    await createRepository(client).listScores()
    expect(from).toHaveBeenCalledWith('scores')
    expect(findCall(calls, 'order')?.[1]).toEqual(['sung_at', { ascending: true }])
  })

  it('throws a specific message when the query fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).listScores()).rejects.toThrow(
      '記録一覧の取得に失敗しました',
    )
  })
})

describe('deleteScore', () => {
  it('deletes from scores by id', async () => {
    const { client, from, calls } = createMockClient({ data: [{ id: 'c1' }] })
    await createRepository(client).deleteScore('c1')
    expect(from).toHaveBeenCalledWith('scores')
    expect(findCall(calls, 'delete')).toBeDefined()
    expect(findCall(calls, 'eq')?.[1]).toEqual(['id', 'c1'])
  })

  it('throws a specific message when the delete fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).deleteScore('c1')).rejects.toThrow(
      '記録の削除に失敗しました',
    )
  })
})

describe('deleteScore with no matching row', () => {
  it('throws when zero rows were deleted (not found or blocked by RLS)', async () => {
    const { client } = createMockClient({ data: [] })
    await expect(createRepository(client).deleteScore('c1')).rejects.toThrow(
      '削除対象の記録が見つかりません',
    )
  })
})

describe('deleteSession with no matching row', () => {
  it('throws when zero rows were deleted (not found or blocked by RLS)', async () => {
    const { client } = createMockClient({ data: [] })
    await expect(createRepository(client).deleteSession('s1')).rejects.toThrow(
      '削除対象の来店が見つかりません',
    )
  })
})

describe('deleteSession', () => {
  it('deletes from sessions by id', async () => {
    const { client, from, calls } = createMockClient({ data: [{ id: 's1' }] })
    await createRepository(client).deleteSession('s1')
    expect(from).toHaveBeenCalledWith('sessions')
    expect(findCall(calls, 'delete')).toBeDefined()
    expect(findCall(calls, 'eq')?.[1]).toEqual(['id', 's1'])
  })

  it('throws a specific message when the delete fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).deleteSession('s1')).rejects.toThrow(
      '来店の削除に失敗しました',
    )
  })
})

describe('error exposure', () => {
  it('keeps the supabase message out of Error.message but in cause and console.error', async () => {
    const { client } = createMockClient({ error: dbError })
    const error = await createRepository(client)
      .deleteScore('c1')
      .catch((e: Error) => e)
    expect((error as Error).message).not.toContain('boom')
    expect((error as Error).cause).toBe(dbError)
    expect(console.error).toHaveBeenCalled()
  })
})

describe('createSession validation', () => {
  it('rejects an unknown brand without calling the DB', async () => {
    const { client, from } = createMockClient()
    await expect(
      createRepository(client).createSession({ brand: 'x' as 'dam', scoring_mode: 'ai' }),
    ).rejects.toThrow('機種')
    expect(from).not.toHaveBeenCalled()
  })

  it('rejects a 101-character store name', async () => {
    const { client, from } = createMockClient()
    await expect(
      createRepository(client).createSession({
        brand: 'dam',
        scoring_mode: 'ai',
        store_name: 'あ'.repeat(101),
      }),
    ).rejects.toThrow('店名')
    expect(from).not.toHaveBeenCalled()
  })

  it('accepts a 100-character store name and trims it', async () => {
    const { client, calls } = createMockClient({ data: { id: 's1' } })
    await createRepository(client).createSession({
      brand: 'dam',
      scoring_mode: 'ai',
      store_name: ` ${'あ'.repeat(100)} `,
    })
    expect((findCall(calls, 'insert')?.[1][0] as { store_name: string }).store_name).toBe(
      'あ'.repeat(100),
    )
  })

  it('treats a blank store name as undefined', async () => {
    const { client, calls } = createMockClient({ data: { id: 's1' } })
    await createRepository(client).createSession({
      brand: 'joysound',
      scoring_mode: 'ai',
      store_name: '   ',
    })
    expect((findCall(calls, 'insert')?.[1][0] as { store_name?: string }).store_name).toBeUndefined()
  })
})
