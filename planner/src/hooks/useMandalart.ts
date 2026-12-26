import { useCallback, useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

export interface MandalartCell {
  body: string
  doneOn: string | null
}

/** `${year}:${cell}`, cell = block * 9 + position, both 0-8 left to right, top to bottom. */
type Cells = Record<string, MandalartCell>
type Row = { year: number; cell: number; body: string; done_on: string | null }

const TABLE = 'mandalart_cells'
const EMPTY: MandalartCell = { body: '', doneOn: null }
const cacheKey = (userId: string) => `planner:mandalart:${userId}`
const keyOf = (year: number, cell: number) => `${year}:${cell}`

/** The centre of each outer block is the same goal as the matching square of the middle block. */
export function cellIndex(block: number, position: number): number {
  return block !== 4 && position === 4 ? 4 * 9 + block : block * 9 + position
}

function readCache(userId: string): Cells {
  try {
    return JSON.parse(localStorage.getItem(cacheKey(userId)) ?? '{}') as Cells
  } catch {
    return {}
  }
}

export function useMandalart() {
  const { user } = useAuth()
  const userId = user.id
  const [cells, setCells] = useState<Cells>(() => readCache(userId))
  const [error, setError] = useState<string | null>(null)
  const cellsRef = useRef(cells)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const unsaved = useRef(new Map<string, MandalartCell>())
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const apply = useCallback(
    (next: Cells) => {
      cellsRef.current = next
      setCells(next)
      try {
        localStorage.setItem(cacheKey(userId), JSON.stringify(next))
      } catch {
        // cache only
      }
    },
    [userId],
  )

  const sync = useCallback(() => {
    clearTimeout(timer.current)
    if (!isSupabaseConfigured) return
    queue.current = queue.current.then(async () => {
      const batch = [...unsaved.current]
      if (!batch.length) return
      const { error: e } = await supabase.from(TABLE).upsert(
        batch.map(([key, c]) => {
          const [year, cell] = key.split(':').map(Number)
          return {
            user_id: userId,
            year,
            cell,
            body: c.body,
            done_on: c.doneOn,
            updated_at: new Date().toISOString(),
          }
        }),
        { onConflict: 'user_id,year,cell' },
      )
      if (e) {
        console.error('[mandalart] save failed', e)
        setError('Your last change is not saved yet.')
        return
      }
      for (const [key, c] of batch) if (unsaved.current.get(key) === c) unsaved.current.delete(key)
      setError(null)
    })
  }, [userId])

  useEffect(() => {
    if (!isSupabaseConfigured) return
    queue.current = queue.current.then(async () => {
      const { data, error: e } = await supabase.from(TABLE).select('*').eq('user_id', userId)
      if (e) {
        setError('Could not load your mandalart.')
        return
      }
      const loaded: Cells = {}
      for (const r of (data ?? []) as Row[])
        loaded[keyOf(r.year, r.cell)] = { body: r.body, doneOn: r.done_on }
      // Anything typed while this was loading wins.
      apply({ ...loaded, ...Object.fromEntries(unsaved.current) })
    })
  }, [apply, userId])

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') sync()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      sync()
    }
  }, [sync])

  const get = (year: number, cell: number) => cells[keyOf(year, cell)] ?? EMPTY

  const set = useCallback(
    (year: number, cell: number, patch: Partial<MandalartCell>) => {
      const key = keyOf(year, cell)
      const next = { ...EMPTY, ...cellsRef.current[key], ...patch }
      unsaved.current.set(key, next)
      apply({ ...cellsRef.current, [key]: next })
      clearTimeout(timer.current)
      timer.current = setTimeout(sync, 500)
    },
    [apply, sync],
  )

  const years = [
    ...new Set(
      Object.entries(cells)
        .filter(([, c]) => c.body.trim())
        .map(([k]) => Number(k.split(':')[0])),
    ),
  ]
  return { get, set, years, error, retry: sync }
}
