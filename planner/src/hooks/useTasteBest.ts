import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type { TasteSticker } from '../types/taste'
import { useAuth } from './useAuth'

export interface TasteBestPick {
  year: number
  stickerId: string
  categoryWinner: boolean
  overallWinner: boolean
  createdAt: string
}

type Row = {
  year: number
  sticker_id: string
  category_winner: boolean
  overall_winner: boolean
  created_at: string
}

export interface TasteBestActions {
  loading: boolean
  error: string | null
  picksFor: (year: number) => TasteBestPick[]
  isPicked: (year: number, stickerId: string) => boolean
  toggle: (year: number, stickerId: string) => void
  addMany: (items: { year: number; stickerId: string }[]) => void
  /** rivals: every pick the winner competed against, so an older winner is replaced. */
  setWinner: (
    year: number,
    winner: TasteSticker,
    rivals: TasteSticker[],
    scope: 'category' | 'overall',
  ) => void
}

const cacheKey = (userId: string) => `planner:tasteBest:${userId}`
const same = (p: TasteBestPick, year: number, id: string) => p.year === year && p.stickerId === id

function readCache(userId: string): TasteBestPick[] {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(userId)) ?? '[]') as TasteBestPick[]
  } catch {
    return []
  }
}

export function useTasteBest(): TasteBestActions {
  const { user } = useAuth()
  const userId = user.id
  const [picks, setPicks] = useState<TasteBestPick[]>(() => readCache(userId))
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)
  const picksRef = useRef(picks)
  const queue = useRef<Promise<void>>(Promise.resolve())

  const apply = useCallback(
    (next: TasteBestPick[]) => {
      picksRef.current = next
      setPicks(next)
      try {
        localStorage.setItem(cacheKey(userId), JSON.stringify(next))
      } catch {
        // cache only
      }
    },
    [userId],
  )

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) return
    const { data, error: e } = await supabase.from('taste_best').select('*').eq('user_id', userId)
    if (e) throw e
    apply(
      ((data ?? []) as Row[]).map((r) => ({
        year: r.year,
        stickerId: r.sticker_id,
        categoryWinner: r.category_winner,
        overallWinner: r.overall_winner,
        createdAt: r.created_at,
      })),
    )
  }, [apply, userId])

  useEffect(() => {
    // Queued with the writes, so a slow load cannot undo a pick made meanwhile.
    queue.current = queue.current
      .then(load)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your best picks'))
      .finally(() => setLoading(false))
  }, [load])

  const commit = useCallback(
    (next: TasteBestPick[], removed: { year: number; stickerId: string }[] = []) => {
      const before = picksRef.current
      const changed = next.filter((p) => !before.includes(p))
      apply(next)
      setError(null)
      if (!isSupabaseConfigured) return
      queue.current = queue.current.then(async () => {
        try {
          for (const r of removed) {
            const { error: e } = await supabase
              .from('taste_best')
              .delete()
              .match({ user_id: userId, year: r.year, sticker_id: r.stickerId })
            if (e) throw e
          }
          if (changed.length) {
            const { error: e } = await supabase.from('taste_best').upsert(
              changed.map((p) => ({
                user_id: userId,
                year: p.year,
                sticker_id: p.stickerId,
                category_winner: p.categoryWinner,
                overall_winner: p.overallWinner,
                created_at: p.createdAt,
              })),
              { onConflict: 'user_id,year,sticker_id' },
            )
            if (e) throw e
          }
        } catch (e) {
          console.error('[taste best] save failed', e)
          setError('Your last pick was not saved. Check your connection and try again.')
          await load().catch(() => {})
        }
      })
    },
    [apply, load, userId],
  )

  const addMany = useCallback(
    (items: { year: number; stickerId: string }[]) => {
      const now = Date.now()
      const fresh = items
        .filter((i) => !picksRef.current.some((p) => same(p, i.year, i.stickerId)))
        .map((i, n) => ({
          ...i,
          categoryWinner: false,
          overallWinner: false,
          createdAt: new Date(now + n).toISOString(),
        }))
      if (fresh.length) commit([...picksRef.current, ...fresh])
    },
    [commit],
  )

  const toggle = useCallback(
    (year: number, stickerId: string) => {
      if (picksRef.current.some((p) => same(p, year, stickerId)))
        commit(
          picksRef.current.filter((p) => !same(p, year, stickerId)),
          [{ year, stickerId }],
        )
      else addMany([{ year, stickerId }])
    },
    [addMany, commit],
  )

  const setWinner = useCallback<TasteBestActions['setWinner']>(
    (year, winner, rivals, scope) => {
      const ids = new Set(rivals.map((s) => s.id))
      const field = scope === 'overall' ? 'overallWinner' : 'categoryWinner'
      commit(
        picksRef.current.map((p) => {
          if (p.year !== year || (scope === 'category' && !ids.has(p.stickerId))) return p
          const wins = p.stickerId === winner.id
          return p[field] === wins ? p : { ...p, [field]: wins }
        }),
      )
    },
    [commit],
  )

  return useMemo(
    () => ({
      loading,
      error,
      picksFor: (year) =>
        picks
          .filter((p) => p.year === year)
          .sort(
            (a, b) =>
              Number(b.overallWinner) - Number(a.overallWinner) ||
              Number(b.categoryWinner) - Number(a.categoryWinner) ||
              a.createdAt.localeCompare(b.createdAt),
          ),
      isPicked: (year, id) => picks.some((p) => same(p, year, id)),
      toggle,
      addMany,
      setWinner,
    }),
    [loading, error, picks, toggle, addMany, setWinner],
  )
}
