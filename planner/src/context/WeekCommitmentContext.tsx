import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { DayKey } from '../types/planner'
import type {
  CommitmentDefaultTask,
  CommitmentPlacementTask,
  WeekCommitment,
  WeekCommitmentPlacement,
  WeekCommitmentStore,
} from '../types/weekCommitment'
import {
  COMMITMENT_COLORS,
  isPlacementComplete,
  remainingSlotsForCommitment,
} from '../types/weekCommitment'
import {
  generateId,
  orderedDayKeys,
  shiftWeekStart,
} from '../lib/weekUtils'
import {
  loadWeekCommitmentStoreLocal,
  saveWeekCommitmentStoreLocal,
} from '../lib/weekCommitmentCache'
import {
  loadWeekCommitmentStoreMerged,
  mergeStores,
  syncWeekCommitmentStore,
  upsertWeekCommitmentPlacementDone,
  upsertWeekCommitmentTaskDone,
} from '../lib/weekCommitmentCloud'
import { registerWeekCommitmentFlusher } from '../lib/weekCommitmentFlush'

export interface WeekCommitmentActions {
  loading: boolean
  commitments: WeekCommitment[]
  placements: WeekCommitmentPlacement[]
  getPlacementsForDay: (dayKey: DayKey) => WeekCommitmentPlacement[]
  getCommitment: (id: string) => WeekCommitment | null
  remainingSlots: (commitmentId: string) => number
  poolSlots: { commitmentId: string; slotIndex: number }[]
  addCommitment: (input?: {
    title?: string
    color?: string
    targetPerWeek?: number
  }) => string
  updateCommitment: (
    id: string,
    updates: Partial<
      Pick<WeekCommitment, 'title' | 'color' | 'targetPerWeek' | 'defaultTasks' | 'sortOrder'>
    >,
  ) => void
  deleteCommitment: (id: string) => void
  placeCommitment: (commitmentId: string, dayKey: DayKey) => string | null
  movePlacement: (placementId: string, dayKey: DayKey) => void
  /** Move a placed block one calendar day forward (wraps into next week). */
  postponePlacement: (placementId: string) => void
  removePlacement: (placementId: string) => void
  addPlacementTask: (placementId: string, label: string) => void
  togglePlacementDone: (placementId: string) => void
  togglePlacementTask: (placementId: string, taskId: string) => void
  deletePlacementTask: (placementId: string, taskId: string) => void
  renamePlacementTask: (placementId: string, taskId: string, label: string) => void
  flushSync: () => Promise<void>
}

function normalizePlacement(p: WeekCommitmentPlacement): WeekCommitmentPlacement {
  return {
    ...p,
    done: Boolean(p.done),
    tasks: p.tasks ?? [],
  }
}

function normalizeStore(store: WeekCommitmentStore): WeekCommitmentStore {
  return {
    commitments: store.commitments,
    placements: store.placements.map(normalizePlacement),
  }
}

const WeekCommitmentContext = createContext<WeekCommitmentActions | null>(null)

function buildTasksFromDefaults(
  defaults: CommitmentDefaultTask[],
): CommitmentPlacementTask[] {
  return defaults.map((d, i) => ({
    id: generateId(),
    label: d.label,
    done: false,
    repeatWeekly: d.repeatWeekly,
    sourceDefaultId: d.id,
    sortOrder: i,
  }))
}

export function WeekCommitmentProvider({
  userId,
  weekStart,
  children,
}: {
  userId: string
  weekStart: string
  children: ReactNode
}) {
  const [loading, setLoading] = useState(true)
  const [store, setStore] = useState<WeekCommitmentStore>(() =>
    normalizeStore(loadWeekCommitmentStoreLocal(userId)),
  )
  const storeRef = useRef(store)
  const weekStartRef = useRef(weekStart)
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncQueue = useRef(Promise.resolve())

  useEffect(() => {
    storeRef.current = store
  }, [store])

  useEffect(() => {
    weekStartRef.current = weekStart
  }, [weekStart])

  const persistLocal = useCallback(
    (next: WeekCommitmentStore) => {
      saveWeekCommitmentStoreLocal(userId, next)
    },
    [userId],
  )

  const enqueueSync = useCallback(
    (next: WeekCommitmentStore): Promise<void> => {
      const job = syncQueue.current.then(() => syncWeekCommitmentStore(userId, next))
      syncQueue.current = job.catch((e) =>
        console.warn('[weekCommitments] sync failed', e),
      )
      return syncQueue.current
    },
    [userId],
  )

  const scheduleSync = useCallback(
    (next: WeekCommitmentStore, immediate = false) => {
      persistLocal(next)
      if (syncTimer.current) clearTimeout(syncTimer.current)
      if (immediate) {
        syncTimer.current = null
        void enqueueSync(next)
        return
      }
      syncTimer.current = setTimeout(() => {
        syncTimer.current = null
        void enqueueSync(storeRef.current)
      }, 400)
    },
    [enqueueSync, persistLocal],
  )

  const flushSync = useCallback(async () => {
    if (syncTimer.current) {
      clearTimeout(syncTimer.current)
      syncTimer.current = null
    }
    persistLocal(storeRef.current)
    await enqueueSync(storeRef.current)
  }, [enqueueSync, persistLocal])

  useEffect(() => {
    registerWeekCommitmentFlusher(flushSync)
    return () => registerWeekCommitmentFlusher(null)
  }, [flushSync])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void (async () => {
      try {
        const merged = await loadWeekCommitmentStoreMerged(userId)
        if (cancelled) return
        // Keep any toggles the user made while cloud fetch was in flight.
        const withLive = normalizeStore(mergeStores(merged, storeRef.current))
        storeRef.current = withLive
        saveWeekCommitmentStoreLocal(userId, withLive)
        setStore(withLive)
      } catch (e) {
        console.warn('[weekCommitments] load failed', e)
        if (!cancelled) {
          const local = loadWeekCommitmentStoreLocal(userId)
          storeRef.current = local
          setStore(local)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userId])

  useEffect(() => {
    const persistAndSync = () => {
      // Sync local first (sync), then kick cloud flush. Keepalive helps the
      // request finish after the tab closes when the browser allows it.
      persistLocal(storeRef.current)
      void flushSync()
    }
    const onPageHide = () => persistAndSync()
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persistAndSync()
    }
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      document.removeEventListener('visibilitychange', onVisibility)
      persistAndSync()
    }
  }, [flushSync, persistLocal])

  const updateStore = useCallback(
    (
      updater: (prev: WeekCommitmentStore) => WeekCommitmentStore,
      options?: { immediate?: boolean },
    ) => {
      setStore((prev) => {
        const next = updater(prev)
        storeRef.current = next
        scheduleSync(next, options?.immediate === true)
        return next
      })
    },
    [scheduleSync],
  )

  const getCommitment = useCallback(
    (id: string) => store.commitments.find((c) => c.id === id) ?? null,
    [store.commitments],
  )

  const getPlacementsForDay = useCallback(
    (dayKey: DayKey) =>
      store.placements
        .filter((p) => p.weekStart === weekStart && p.dayKey === dayKey)
        .sort((a, b) => {
          const aDone = Number(isPlacementComplete(a))
          const bDone = Number(isPlacementComplete(b))
          if (aDone !== bDone) return aDone - bDone
          return a.sortOrder - b.sortOrder
        }),
    [store.placements, weekStart],
  )

  const remainingSlots = useCallback(
    (commitmentId: string) => {
      const c = store.commitments.find((x) => x.id === commitmentId)
      if (!c) return 0
      return remainingSlotsForCommitment(c, store.placements, weekStart)
    },
    [store.commitments, store.placements, weekStart],
  )

  const poolSlots = useMemo(() => {
    const slots: { commitmentId: string; slotIndex: number }[] = []
    for (const c of store.commitments) {
      const rem = remainingSlotsForCommitment(c, store.placements, weekStart)
      for (let i = 0; i < rem; i++) {
        slots.push({ commitmentId: c.id, slotIndex: i })
      }
    }
    return slots
  }, [store.commitments, store.placements, weekStart])

  const value = useMemo<WeekCommitmentActions>(
    () => ({
      loading,
      commitments: store.commitments,
      placements: store.placements,
      getPlacementsForDay,
      getCommitment,
      remainingSlots,
      poolSlots,
      addCommitment: (input) => {
        const id = generateId()
        const color =
          input?.color ??
          COMMITMENT_COLORS[store.commitments.length % COMMITMENT_COLORS.length]
        const entry: WeekCommitment = {
          id,
          title: (input?.title ?? '새 커밋먼트').trim() || '새 커밋먼트',
          color,
          targetPerWeek: Math.max(0, Math.min(21, input?.targetPerWeek ?? 1)),
          defaultTasks: [],
          sortOrder: store.commitments.length,
        }
        updateStore((prev) => ({
          ...prev,
          commitments: [...prev.commitments, entry],
        }))
        return id
      },
      updateCommitment: (id, updates) => {
        updateStore((prev) => ({
          ...prev,
          commitments: prev.commitments.map((c) => {
            if (c.id !== id) return c
            return {
              ...c,
              ...updates,
              id: c.id,
              title: updates.title !== undefined ? updates.title.trim() || c.title : c.title,
              targetPerWeek:
                updates.targetPerWeek !== undefined
                  ? Math.max(0, Math.min(21, updates.targetPerWeek))
                  : c.targetPerWeek,
            }
          }),
        }))
      },
      deleteCommitment: (id) => {
        updateStore((prev) => ({
          commitments: prev.commitments.filter((c) => c.id !== id),
          placements: prev.placements.filter((p) => p.commitmentId !== id),
        }))
      },
      placeCommitment: (commitmentId, dayKey) => {
        const commitment = storeRef.current.commitments.find((c) => c.id === commitmentId)
        if (!commitment) return null
        const rem = remainingSlotsForCommitment(
          commitment,
          storeRef.current.placements,
          weekStartRef.current,
        )
        if (rem <= 0) return null

        const id = generateId()
        const sameDay = storeRef.current.placements.filter(
          (p) => p.weekStart === weekStartRef.current && p.dayKey === dayKey,
        )
        const placement: WeekCommitmentPlacement = {
          id,
          weekStart: weekStartRef.current,
          commitmentId,
          dayKey,
          sortOrder: sameDay.length,
          done: false,
          tasks: buildTasksFromDefaults(commitment.defaultTasks),
        }
        updateStore((prev) => ({
          ...prev,
          placements: [...prev.placements, placement],
        }))
        return id
      },
      movePlacement: (placementId, dayKey) => {
        updateStore((prev) => {
          const target = prev.placements.find((p) => p.id === placementId)
          if (!target || target.dayKey === dayKey) return prev
          const maxOrder = prev.placements
            .filter(
              (p) =>
                p.weekStart === target.weekStart &&
                p.dayKey === dayKey &&
                p.id !== placementId,
            )
            .reduce((m, p) => Math.max(m, p.sortOrder), -1)
          return {
            ...prev,
            placements: prev.placements.map((p) =>
              p.id === placementId
                ? { ...p, dayKey, sortOrder: maxOrder + 1 }
                : p,
            ),
          }
        })
      },
      postponePlacement: (placementId) => {
        updateStore(
          (prev) => {
            const target = prev.placements.find((p) => p.id === placementId)
            if (!target) return prev
            const order = orderedDayKeys()
            const idx = order.indexOf(target.dayKey)
            const nextDayKey =
              idx >= 0 && idx < order.length - 1 ? order[idx + 1]! : order[0]!
            const nextWeekStart =
              idx >= 0 && idx < order.length - 1
                ? target.weekStart
                : shiftWeekStart(target.weekStart, 1)
            if (
              nextDayKey === target.dayKey &&
              nextWeekStart === target.weekStart
            ) {
              return prev
            }
            const maxOrder = prev.placements
              .filter(
                (p) =>
                  p.weekStart === nextWeekStart &&
                  p.dayKey === nextDayKey &&
                  p.id !== placementId,
              )
              .reduce((m, p) => Math.max(m, p.sortOrder), -1)
            return {
              ...prev,
              placements: prev.placements.map((p) =>
                p.id === placementId
                  ? {
                      ...p,
                      weekStart: nextWeekStart,
                      dayKey: nextDayKey,
                      sortOrder: maxOrder + 1,
                      updatedAt: new Date().toISOString(),
                    }
                  : p,
              ),
            }
          },
          { immediate: true },
        )
      },
      removePlacement: (placementId) => {
        updateStore((prev) => ({
          ...prev,
          placements: prev.placements.filter((p) => p.id !== placementId),
        }))
      },
      addPlacementTask: (placementId, label) => {
        const trimmed = label.trim()
        if (!trimmed) return
        const now = new Date().toISOString()
        updateStore((prev) => ({
          ...prev,
          placements: prev.placements.map((p) => {
            if (p.id !== placementId) return p
            const task: CommitmentPlacementTask = {
              id: generateId(),
              label: trimmed,
              done: false,
              repeatWeekly: false,
              sortOrder: p.tasks.length,
              updatedAt: now,
            }
            return {
              ...p,
              done: false,
              updatedAt: now,
              tasks: [...p.tasks, task],
            }
          }),
        }))
      },
      togglePlacementDone: (placementId) => {
        const now = new Date().toISOString()
        const current = storeRef.current.placements.find((p) => p.id === placementId)
        if (!current) return
        const nextDone = !isPlacementComplete(current)
        const saved: WeekCommitmentPlacement = {
          ...current,
          done: nextDone,
          updatedAt: now,
          tasks: nextDone
            ? current.tasks.map((t) =>
                t.done ? t : { ...t, done: true, updatedAt: now },
              )
            : current.tasks,
        }
        updateStore(
          (prev) => ({
            ...prev,
            placements: prev.placements.map((p) => (p.id === placementId ? saved : p)),
          }),
          { immediate: true },
        )
        void upsertWeekCommitmentPlacementDone(userId, saved).catch((e) =>
          console.warn('[weekCommitments] placement done upsert failed', e),
        )
        if (nextDone) {
          for (const t of saved.tasks) {
            void upsertWeekCommitmentTaskDone(userId, {
              ...t,
              placementId,
            }).catch((e) => console.warn('[weekCommitments] task done upsert failed', e))
          }
        }
      },
      togglePlacementTask: (placementId, taskId) => {
        const now = new Date().toISOString()
        const placement = storeRef.current.placements.find((p) => p.id === placementId)
        const current = placement?.tasks.find((t) => t.id === taskId)
        if (!placement || !current) return
        const toggled: CommitmentPlacementTask = {
          ...current,
          done: !current.done,
          updatedAt: now,
        }
        const nextTasks = placement.tasks.map((t) => (t.id === taskId ? toggled : t))
        const allDone = nextTasks.length > 0 && nextTasks.every((t) => t.done)
        const saved: WeekCommitmentPlacement = {
          ...placement,
          tasks: nextTasks,
          done: allDone,
          updatedAt: now,
        }
        updateStore(
          (prev) => ({
            ...prev,
            placements: prev.placements.map((p) => (p.id === placementId ? saved : p)),
          }),
          { immediate: true },
        )
        void upsertWeekCommitmentTaskDone(userId, {
          ...toggled,
          placementId,
        }).catch((e) => console.warn('[weekCommitments] task done upsert failed', e))
        void upsertWeekCommitmentPlacementDone(userId, saved).catch((e) =>
          console.warn('[weekCommitments] placement done upsert failed', e),
        )
      },
      deletePlacementTask: (placementId, taskId) => {
        updateStore((prev) => ({
          ...prev,
          placements: prev.placements.map((p) => {
            if (p.id !== placementId) return p
            return { ...p, tasks: p.tasks.filter((t) => t.id !== taskId) }
          }),
        }))
      },
      renamePlacementTask: (placementId, taskId, label) => {
        const trimmed = label.trim()
        if (!trimmed) return
        updateStore((prev) => ({
          ...prev,
          placements: prev.placements.map((p) => {
            if (p.id !== placementId) return p
            return {
              ...p,
              tasks: p.tasks.map((t) =>
                t.id === taskId ? { ...t, label: trimmed } : t,
              ),
            }
          }),
        }))
      },
      flushSync,
    }),
    [
      loading,
      store.commitments,
      store.placements,
      getPlacementsForDay,
      getCommitment,
      remainingSlots,
      poolSlots,
      updateStore,
      flushSync,
    ],
  )

  return (
    <WeekCommitmentContext.Provider value={value}>
      {children}
    </WeekCommitmentContext.Provider>
  )
}

export function useWeekCommitments(): WeekCommitmentActions {
  const ctx = useContext(WeekCommitmentContext)
  if (!ctx) {
    throw new Error('useWeekCommitments must be used within WeekCommitmentProvider')
  }
  return ctx
}

/** Safe optional access when provider may be absent (tests). */
export function useWeekCommitmentsOptional(): WeekCommitmentActions | null {
  return useContext(WeekCommitmentContext)
}
