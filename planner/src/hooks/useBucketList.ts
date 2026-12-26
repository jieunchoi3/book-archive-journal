import { useCallback, useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { todayKey } from '../types/compass'
import { useAuth } from './useAuth'

export interface BucketItem {
  id: string
  year: number
  body: string
  doneOn: string | null
  createdAt: string
}

type Row = { id: string; year: number; body: string; done_on: string | null; created_at: string }

const TABLE = 'bucket_items'
const cacheKey = (userId: string) => `planner:bucketList:${userId}`

function readCache(userId: string): BucketItem[] {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(userId)) ?? '[]') as BucketItem[]
  } catch {
    return []
  }
}

export function useBucketList() {
  const { user } = useAuth()
  const userId = user.id
  const [items, setItems] = useState<BucketItem[]>(() => readCache(userId))
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)
  const itemsRef = useRef(items)
  const queue = useRef<Promise<void>>(Promise.resolve())
  /** Writes not confirmed yet: a value to save, or null to delete. */
  const unsaved = useRef(new Map<string, BucketItem | null>())

  const apply = useCallback(
    (next: BucketItem[]) => {
      itemsRef.current = next
      setItems(next)
      try {
        localStorage.setItem(cacheKey(userId), JSON.stringify(next))
      } catch {
        // cache only
      }
    },
    [userId],
  )

  const sync = useCallback(() => {
    if (!isSupabaseConfigured) return
    queue.current = queue.current.then(async () => {
      try {
        for (const [id, item] of [...unsaved.current]) {
          const { error: e } = item
            ? await supabase.from(TABLE).upsert(
                {
                  user_id: userId,
                  id,
                  year: item.year,
                  body: item.body,
                  done_on: item.doneOn,
                  created_at: item.createdAt,
                },
                { onConflict: 'user_id,id' },
              )
            : await supabase.from(TABLE).delete().match({ user_id: userId, id })
          if (e) throw e
          if (unsaved.current.get(id) === item) unsaved.current.delete(id)
        }
        setError(null)
      } catch (e) {
        console.error('[bucket list] save failed', e)
        setError('Your last change is not saved yet.')
      }
    })
  }, [userId])

  useEffect(() => {
    if (!isSupabaseConfigured) return
    queue.current = queue.current.then(async () => {
      const { data, error: e } = await supabase.from(TABLE).select('*').eq('user_id', userId)
      setLoading(false)
      if (e) {
        setError('Could not load your bucket list.')
        return
      }
      const loaded = new Map(
        ((data ?? []) as Row[]).map((r) => [
          r.id,
          { id: r.id, year: r.year, body: r.body, doneOn: r.done_on, createdAt: r.created_at },
        ]),
      )
      // Anything typed while this was loading wins.
      for (const [id, item] of unsaved.current) {
        if (item) loaded.set(id, item)
        else loaded.delete(id)
      }
      apply([...loaded.values()])
    })
  }, [apply, userId])

  const put = useCallback(
    (changed: BucketItem[]) => {
      const ids = new Set(changed.map((i) => i.id))
      for (const item of changed) unsaved.current.set(item.id, item)
      apply([...itemsRef.current.filter((i) => !ids.has(i.id)), ...changed])
      sync()
    },
    [apply, sync],
  )

  const add = useCallback(
    (year: number, bodies: string[]) => {
      const now = Date.now()
      put(
        bodies
          .map((b) => b.trim())
          .filter(Boolean)
          .map((body, n) => ({
            id: crypto.randomUUID(),
            year,
            body,
            doneOn: null,
            createdAt: new Date(now + n).toISOString(),
          })),
      )
    },
    [put],
  )

  const update = useCallback(
    (id: string, patch: Partial<Pick<BucketItem, 'body' | 'year'>>) => {
      const item = itemsRef.current.find((i) => i.id === id)
      if (item) put([{ ...item, ...patch }])
    },
    [put],
  )

  const toggle = useCallback(
    (id: string) => {
      const item = itemsRef.current.find((i) => i.id === id)
      if (item) put([{ ...item, doneOn: item.doneOn ? null : todayKey() }])
    },
    [put],
  )

  const remove = useCallback(
    (id: string) => {
      unsaved.current.set(id, null)
      apply(itemsRef.current.filter((i) => i.id !== id))
      sync()
    },
    [apply, sync],
  )

  return {
    items,
    loading,
    error,
    retry: sync,
    add,
    update,
    toggle,
    remove,
    restore: (item: BucketItem) => put([item]),
  }
}
