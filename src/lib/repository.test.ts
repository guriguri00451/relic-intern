import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

// 既定 export の生成時に環境変数チェックで落ちないよう supabase 本体は差し替える
vi.mock('./supabase', () => ({ supabase: {} }))

import { createRepository } from './repository'

type Result = { data?: unknown; error?: { message: string } | null }

// チェーン可能なクエリビルダのモック。await / single / maybeSingle のどれでも result を返す
function createMockClient(result: Result = { data: null, error: null }) {
  const calls: Array<[string, unknown[]]> = []
  const resolved = { data: result.data ?? null, error: result.error ?? null }
  const builder: Record<string, unknown> = {}
  for (const method of ['insert', 'update', 'delete', 'select', 'eq', 'order']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args])
      return builder
    }
  }
  builder.single = () => Promise.resolve(resolved)
  builder.maybeSingle = () => Promise.resolve(resolved)
  builder.then = (resolve: (value: unknown) => unknown) => Promise.resolve(resolved).then(resolve)
  const from = vi.fn((table: string) => {
    calls.push(['from', [table]])
    return builder
  })
  return { client: { from } as unknown as SupabaseClient, from, calls }
}

const dbError = { message: 'boom' }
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
    ).rejects.toThrow('来店の開始に失敗しました: boom')
  })
})

describe('endSession', () => {
  it('updates only ended_at for the given id', async () => {
    const { client, from, calls } = createMockClient({ data: { id: 's1' } })
    await createRepository(client).endSession('s1')
    expect(from).toHaveBeenCalledWith('sessions')
    const payload = findCall(calls, 'update')?.[1][0] as Record<string, unknown>
    expect(Object.keys(payload)).toEqual(['ended_at'])
    expect(findCall(calls, 'eq')?.[1]).toEqual(['id', 's1'])
  })

  it('throws a specific message when the update fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).endSession('s1')).rejects.toThrow(
      '来店の終了に失敗しました: boom',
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
      '来店の取得に失敗しました: boom',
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
      '来店一覧の取得に失敗しました: boom',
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
      '記録の追加に失敗しました: boom',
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
      '記録一覧の取得に失敗しました: boom',
    )
  })
})

describe('deleteScore', () => {
  it('deletes from scores by id', async () => {
    const { client, from, calls } = createMockClient()
    await createRepository(client).deleteScore('c1')
    expect(from).toHaveBeenCalledWith('scores')
    expect(findCall(calls, 'delete')).toBeDefined()
    expect(findCall(calls, 'eq')?.[1]).toEqual(['id', 'c1'])
  })

  it('throws a specific message when the delete fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).deleteScore('c1')).rejects.toThrow(
      '記録の削除に失敗しました: boom',
    )
  })
})

describe('deleteSession', () => {
  it('deletes from sessions by id', async () => {
    const { client, from, calls } = createMockClient()
    await createRepository(client).deleteSession('s1')
    expect(from).toHaveBeenCalledWith('sessions')
    expect(findCall(calls, 'delete')).toBeDefined()
    expect(findCall(calls, 'eq')?.[1]).toEqual(['id', 's1'])
  })

  it('throws a specific message when the delete fails', async () => {
    const { client } = createMockClient({ error: dbError })
    await expect(createRepository(client).deleteSession('s1')).rejects.toThrow(
      '来店の削除に失敗しました: boom',
    )
  })
})
