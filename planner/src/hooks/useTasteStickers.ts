import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  TasteCategory,
  TasteSticker,
  TasteStore,
  TasteSubcategory,
} from '../types/taste'
import {
  DEFAULT_TASTE_BACKGROUND,
  DEFAULT_TASTE_CATEGORIES,
  emptyTasteStore,
  monthKeyFromParts,
  nextCategoryAccent,
  randomPolaroidStripColor,
  hasTasteDate,
  stripColorFromId,
  tasteCategoryMeta,
  tasteSubcategoryMeta,
} from '../types/taste'
import { markTasteStickersDeleted } from '../lib/tasteCloud'
import {
  exportTasteBackupJson,
  importTasteBackupJson,
  isTasteCloudEmpty,
  loadTasteStoreLocalOnly,
  loadTasteStoreLocalRow,
  publishLocalTasteIfNeeded,
  reloadTasteStoreFromCloud,
  restoreTasteCategoriesIfNeeded,
  saveTasteStore,
  shouldReloadTasteFromCloud,
  syncTasteManual,
  syncTasteStoreWithCloud,
} from '../lib/tasteStorage'
import { ensureTasteStoreHydrated, uploadTasteStickerPhoto } from '../lib/tasteMedia'
import { isSupabaseConfigured } from '../lib/supabase'
import { generateId, getTodayKey } from '../lib/weekUtils'
import { useAuth } from './useAuth'

export const SAVE_FAILED =
  '저장하지 못했어. 적은 내용은 그대로 있으니까, 인터넷 연결을 확인하고 다시 눌러줘.'

export type TasteBrowseMode = 'month' | 'atlas'

export type TasteStickerInput = {
  categoryId: string
  subcategoryId?: string
  title: string
  subtitle?: string
  note?: string
  link?: string
  dateKey?: string
  imageDataUrl?: string
  colorHex?: string
}

export type TasteStickerPatch = Partial<
  Pick<
    TasteSticker,
    | 'title'
    | 'subtitle'
    | 'note'
    | 'link'
    | 'categoryId'
    | 'subcategoryId'
    | 'dateKey'
    | 'imageDataUrl'
    | 'colorHex'
  >
>

export interface TasteActions {
  loading: boolean
  syncing: boolean
  syncError: string | null
  cloudEmpty: boolean
  stickers: TasteSticker[]
  categories: TasteCategory[]
  year: number
  month: number
  monthKey: string
  /** Resolved background for the viewed month (custom or default stripe). */
  backgroundUrl: string
  hasCustomBackground: boolean
  setViewMonth: (year: number, month: number) => void
  browseMode: TasteBrowseMode
  setBrowseMode: (mode: TasteBrowseMode) => void
  kindFilter: string | 'all'
  setKindFilter: (kind: string | 'all') => void
  subFilter: string | 'all'
  setSubFilter: (sub: string | 'all') => void
  visibleStickers: TasteSticker[]
  monthCount: number
  addSticker: (input: TasteStickerInput) => TasteSticker | null
  updateSticker: (id: string, patch: TasteStickerPatch) => void
  getSticker: (id: string) => TasteSticker | undefined
  /** Saves now instead of in the background; rejects if this sticker did not reach storage. */
  saveNow: (id: string) => Promise<void>
  deleteSticker: (id: string) => void
  deleteStickers: (ids: string[]) => void
  updateStickersCategory: (ids: string[], categoryId: string, subcategoryId?: string) => void
  addCategory: (name: string) => TasteCategory | null
  renameCategory: (id: string, name: string) => void
  deleteCategory: (id: string) => void
  moveCategoryIntoCategory: (sourceId: string, targetId: string) => boolean
  addSubcategory: (categoryId: string, name: string) => TasteSubcategory | null
  renameSubcategory: (categoryId: string, subcategoryId: string, name: string) => void
  deleteSubcategory: (categoryId: string, subcategoryId: string) => void
  setMonthBackground: (monthKey: string, dataUrl: string) => void
  clearMonthBackground: (monthKey: string) => void
  reloadFromCloud: () => Promise<void>
  exportBackup: () => void
  importBackup: (file: File) => Promise<boolean>
}

function randomTilt() {
  const options = [-3.5, -2, -1, 1.5, 2.5, 3.5]
  return options[Math.floor(Math.random() * options.length)] ?? 2
}

type LegacyCategory = Omit<TasteCategory, 'subcategories'> & {
  subcategories?: TasteSubcategory[]
}

type LegacySticker = Omit<TasteSticker, 'stripColor' | 'categoryId' | 'subcategoryId' | 'colorHex'> & {
  kind?: string
  categoryId?: string
  subcategoryId?: string
  stripColor?: string
  colorHex?: string
}

function normalizeSubcategories(raw: TasteSubcategory[] | undefined): TasteSubcategory[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((s) => ({
      id: s.id || generateId(),
      name: (s.name || 'Untitled').trim() || 'Untitled',
    }))
    .filter((s) => Boolean(s.id))
}

function normalizeCategories(raw: TasteCategory[] | undefined): TasteCategory[] {
  if (!raw || raw.length === 0) {
    return DEFAULT_TASTE_CATEGORIES.map((c) => ({
      ...c,
      subcategories: c.subcategories.map((s) => ({ ...s })),
    }))
  }
  return (raw as LegacyCategory[]).map((c) => ({
    id: c.id,
    name: (c.name || 'Untitled').trim() || 'Untitled',
    accent: c.accent || '#AF52DE',
    youtube: Boolean(c.youtube) || c.id === 'music' || c.name.trim().toLowerCase() === 'music',
    subcategories: normalizeSubcategories(c.subcategories),
  }))
}

function resolveSubcategoryId(
  category: TasteCategory,
  subcategoryId: string | undefined | null,
): string {
  if (!subcategoryId) return ''
  return tasteSubcategoryMeta(category, subcategoryId) ? subcategoryId : ''
}

function normalizeSticker(raw: LegacySticker, categories: TasteCategory[]): TasteSticker {
  let categoryId = raw.categoryId || raw.kind || 'other'
  if (categoryId === 'song') categoryId = 'music'
  if (!categories.some((c) => c.id === categoryId)) {
    categoryId = categories[categories.length - 1]?.id ?? 'other'
  }
  const meta = tasteCategoryMeta(categories, categoryId)
  return {
    id: raw.id,
    categoryId,
    subcategoryId: resolveSubcategoryId(meta, raw.subcategoryId),
    title: raw.title ?? '',
    subtitle: raw.subtitle ?? '',
    note: raw.note ?? '',
    link: raw.link ?? '',
    imageDataUrl: raw.imageDataUrl ?? '',
    colorHex: raw.colorHex ?? '',
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : '',
    createdAt: raw.createdAt,
    tilt: raw.tilt ?? randomTilt(),
    stripColor: raw.stripColor || stripColorFromId(raw.id),
    accent: meta.accent,
  }
}

function normalizeStore(loaded: TasteStore): TasteStore {
  const categories = normalizeCategories(loaded.categories)
  const stickers = (loaded.stickers as LegacySticker[]).map((s) =>
    normalizeSticker(s, categories),
  )
  const monthBackgrounds =
    loaded.monthBackgrounds && typeof loaded.monthBackgrounds === 'object'
      ? { ...loaded.monthBackgrounds }
      : {}
  return { categories, stickers, monthBackgrounds }
}

function storeNeedsMigration(loaded: TasteStore, normalized: TasteStore): boolean {
  return (
    (loaded.stickers as LegacySticker[]).some(
      (s) => !s.stripColor || !s.categoryId || s.subcategoryId === undefined,
    ) ||
    (loaded.categories as LegacyCategory[] | undefined)?.some(
      (c) => !Array.isArray(c.subcategories),
    ) ||
    loaded.stickers.some((s, i) => {
      const n = normalized.stickers[i]
      const legacy = s as LegacySticker
      return !n || n.categoryId !== (legacy.categoryId || legacy.kind)
    })
  )
}

export function useTasteStickers(): TasteActions {
  const { user } = useAuth()
  const userId = user.id
  const today = new Date()
  const [store, setStore] = useState<TasteStore>(emptyTasteStore)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [cloudEmpty, setCloudEmpty] = useState(false)
  const [viewMonth, setViewMonthState] = useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }))
  const [browseMode, setBrowseMode] = useState<TasteBrowseMode>('atlas')
  const [kindFilter, setKindFilterState] = useState<string | 'all'>('all')
  const [subFilter, setSubFilter] = useState<string | 'all'>('all')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const storeRef = useRef(store)
  useEffect(() => {
    storeRef.current = store
  }, [store])

  const setKindFilter = useCallback((kind: string | 'all') => {
    setKindFilterState(kind)
    setSubFilter('all')
  }, [])

  const reloadFromCloud = useCallback(async () => {
    setSyncing(true)
    setSyncError(null)
    try {
      const loaded = await syncTasteManual(userId)
      setStore(normalizeStore(loaded))
      setCloudEmpty(await isTasteCloudEmpty(userId))
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not sync with Supabase'
      console.error('[taste] manual sync failed', e)
      setSyncError(message)
    } finally {
      setSyncing(false)
    }
  }, [userId])

  useEffect(() => {
    let cancelled = false

    const applyLoaded = (loaded: TasteStore, allowPersist: boolean) => {
      const next = normalizeStore(loaded)
      setStore(next)
      if (!allowPersist) return
      if (storeNeedsMigration(loaded, next)) {
        void saveTasteStore(userId, next)
      }
    }

    void (async () => {
      setLoading(true)
      setSyncError(null)
      let local = emptyTasteStore()
      try {
        local = await loadTasteStoreLocalOnly(userId)
        if (cancelled) return
        applyLoaded(local, false)
      } finally {
        if (!cancelled) setLoading(false)
      }

      setSyncing(true)
      try {
        const syncWork = async () => {
          const localRow = await loadTasteStoreLocalRow(userId)
          await publishLocalTasteIfNeeded(userId, local, localRow?.updatedAt)

          const preferCloud = await shouldReloadTasteFromCloud(userId)
          let loaded = preferCloud
            ? await reloadTasteStoreFromCloud(userId)
            : await syncTasteStoreWithCloud(userId)

          const restored = await restoreTasteCategoriesIfNeeded(userId)
          if (restored) loaded = restored
          return loaded
        }

        // Don't hang the Taste tab forever if cloud/media hydration stalls.
        const loaded = await Promise.race([
          syncWork(),
          new Promise<TasteStore>((_, reject) => {
            window.setTimeout(
              () => reject(new Error('Taste cloud sync timed out — showing local data')),
              20_000,
            )
          }),
        ])

        if (cancelled) return

        applyLoaded(loaded, true)
        setCloudEmpty(await isTasteCloudEmpty(userId))
      } catch (e) {
        console.warn('[taste] background sync failed', e)
        if (!cancelled) {
          setSyncError(
            e instanceof Error ? e.message : 'Could not sync taste data from Supabase',
          )
        }
      } finally {
        if (!cancelled) setSyncing(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [userId])

  const flushPendingSave = useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    void saveTasteStore(userId, storeRef.current).catch((e) => {
      console.error('[taste] flush save failed', e)
    })
  }, [userId])

  useEffect(() => {
    const onPageHide = () => flushPendingSave()
    const onVisibilityHidden = () => {
      if (document.visibilityState === 'hidden') flushPendingSave()
    }
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibilityHidden)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      document.removeEventListener('visibilitychange', onVisibilityHidden)
      flushPendingSave()
    }
  }, [flushPendingSave])

  useEffect(() => {
    const resync = () => {
      if (document.visibilityState !== 'visible') return
      flushPendingSave()
      void (async () => {
        try {
          // Let the flush write land before merging cloud, so focus don't wipe local.
          await new Promise((r) => setTimeout(r, 50))
          const loaded = await syncTasteStoreWithCloud(userId)
          const hydrated = await ensureTasteStoreHydrated(userId, loaded)
          setStore(normalizeStore(hydrated))
          setCloudEmpty(false)
          setSyncError(null)
        } catch (e) {
          console.warn('[taste] focus sync failed', e)
        }
      })()
    }
    document.addEventListener('visibilitychange', resync)
    window.addEventListener('focus', resync)
    return () => {
      document.removeEventListener('visibilitychange', resync)
      window.removeEventListener('focus', resync)
    }
  }, [userId, flushPendingSave])

  const persist = useCallback(
    (next: TasteStore, options?: { immediate?: boolean }) => {
      storeRef.current = next
      setStore(next)
      if (saveTimer.current) clearTimeout(saveTimer.current)

      const save = () => {
        void saveTasteStore(userId, storeRef.current).catch((e) => {
          console.error('[taste] save failed', e)
          setSyncError(e instanceof Error ? e.message : 'Could not save taste data to Supabase')
        })
      }

      if (options?.immediate) {
        save()
        return
      }

      saveTimer.current = setTimeout(save, 300)
    },
    [userId],
  )

  /** Always derive from storeRef so rapid edits do not overwrite each other. */
  const updateStore = useCallback(
    (updater: (prev: TasteStore) => TasteStore, options?: { immediate?: boolean }) => {
      persist(updater(storeRef.current), options)
    },
    [persist],
  )

  const monthKey = monthKeyFromParts(viewMonth.year, viewMonth.month)
  const monthPrefix = monthKey
  const customBackground = store.monthBackgrounds[monthKey] ?? ''
  const backgroundUrl = customBackground || DEFAULT_TASTE_BACKGROUND
  const hasCustomBackground = Boolean(customBackground)

  const visibleStickers = useMemo(() => {
    let list = store.stickers
    if (browseMode === 'month') {
      // Undated stickers only live in View all.
      list = list.filter((s) => hasTasteDate(s.dateKey) && s.dateKey.startsWith(monthPrefix))
    }
    if (kindFilter !== 'all') {
      list = list.filter((s) => s.categoryId === kindFilter)
      if (subFilter !== 'all') {
        list = list.filter((s) => s.subcategoryId === subFilter)
      }
    }
    return [...list].sort((a, b) => {
      const aDated = hasTasteDate(a.dateKey)
      const bDated = hasTasteDate(b.dateKey)
      if (aDated && bDated) {
        return b.dateKey.localeCompare(a.dateKey) || b.createdAt.localeCompare(a.createdAt)
      }
      if (!aDated && !bDated) return b.createdAt.localeCompare(a.createdAt)
      // Dated items first (newest date), then undated.
      return aDated ? -1 : 1
    })
  }, [store.stickers, browseMode, monthPrefix, kindFilter, subFilter])

  const monthCount = useMemo(
    () =>
      store.stickers.filter(
        (s) => hasTasteDate(s.dateKey) && s.dateKey.startsWith(monthPrefix),
      ).length,
    [store.stickers, monthPrefix],
  )

  const addSticker: TasteActions['addSticker'] = useCallback(
    ({ categoryId, subcategoryId, title, subtitle, note, link, dateKey, imageDataUrl, colorHex }) => {
      const trimmed = title.trim()
      const hex = colorHex?.trim() ?? ''
      if (!trimmed && !hex) return null
      const meta = tasteCategoryMeta(store.categories, categoryId)
      const sticker: TasteSticker = {
        id: generateId(),
        categoryId: meta.id,
        subcategoryId: resolveSubcategoryId(meta, subcategoryId),
        title: trimmed || hex.toUpperCase(),
        subtitle: subtitle?.trim() ?? '',
        note: note?.trim() ?? '',
        link: link?.trim() ?? '',
        imageDataUrl: hex ? '' : (imageDataUrl ?? ''),
        colorHex: hex,
        dateKey:
          dateKey === undefined
            ? getTodayKey()
            : hasTasteDate(dateKey.trim())
              ? dateKey.trim()
              : '',
        createdAt: new Date().toISOString(),
        tilt: randomTilt(),
        stripColor: randomPolaroidStripColor(),
        accent: meta.accent,
      }
      updateStore((prev) => ({ ...prev, stickers: [sticker, ...prev.stickers] }))
      return sticker
    },
    [updateStore],
  )

  const updateSticker: TasteActions['updateSticker'] = useCallback(
    (id, patch) => {
      updateStore((prev) => ({
        ...prev,
        stickers: prev.stickers.map((s) => {
          if (s.id !== id) return s
          const next = { ...s, ...patch }
          const categoryId = patch.categoryId ?? s.categoryId
          const meta = tasteCategoryMeta(prev.categories, categoryId)
          next.categoryId = meta.id
          next.accent = meta.accent
          if (patch.categoryId != null || patch.subcategoryId != null) {
            next.subcategoryId = resolveSubcategoryId(
              meta,
              patch.subcategoryId !== undefined ? patch.subcategoryId : s.subcategoryId,
            )
          }
          if (patch.title != null) next.title = patch.title.trim()
          if (patch.subtitle != null) next.subtitle = patch.subtitle.trim()
          if (patch.note != null) next.note = patch.note.trim()
          if (patch.link != null) next.link = patch.link.trim()
          if (patch.colorHex != null) {
            next.colorHex = patch.colorHex.trim()
            if (next.colorHex) next.imageDataUrl = ''
          }
          if (patch.imageDataUrl != null) {
            next.imageDataUrl = patch.imageDataUrl
            if (patch.imageDataUrl) next.colorHex = ''
          }
          if (patch.dateKey != null) {
            const trimmed = patch.dateKey.trim()
            next.dateKey = hasTasteDate(trimmed) ? trimmed : ''
          }
          return next
        }),
      }))
    },
    [updateStore],
  )

  const getSticker = useCallback(
    (id: string) => storeRef.current.stickers.find((s) => s.id === id),
    [],
  )

  const saveNow = useCallback(
    async (id: string) => {
      if (saveTimer.current) {
        clearTimeout(saveTimer.current)
        saveTimer.current = null
      }
      const save = async () => {
        const photo = getSticker(id)?.imageDataUrl
        if (isSupabaseConfigured && photo && !(await uploadTasteStickerPhoto(userId, id, photo)))
          throw new Error('Could not upload the photo')
        await saveTasteStore(userId, storeRef.current)
      }
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        await Promise.race([
          save(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('Saving took too long')), 30_000)
          }),
        ])
        setSyncError(null)
      } catch (e) {
        console.error('[taste] save failed', e)
        setSyncError(e instanceof Error ? e.message : 'Could not save taste data to Supabase')
        throw e
      } finally {
        clearTimeout(timer)
      }
    },
    [getSticker, userId],
  )

  const deleteSticker = useCallback(
    (id: string) => {
      updateStore((prev) => markTasteStickersDeleted(prev, [id]), { immediate: true })
    },
    [updateStore],
  )

  const deleteStickers = useCallback(
    (ids: string[]) => {
      if (!ids.length) return
      updateStore((prev) => markTasteStickersDeleted(prev, ids), { immediate: true })
    },
    [updateStore],
  )

  const updateStickersCategory = useCallback(
    (ids: string[], categoryId: string, subcategoryId?: string) => {
      if (!ids.length) return
      const idSet = new Set(ids)
      const meta = tasteCategoryMeta(store.categories, categoryId)
      const resolvedSub = resolveSubcategoryId(meta, subcategoryId ?? '')
      updateStore((prev) => ({
        ...prev,
        stickers: prev.stickers.map((s) => {
          if (!idSet.has(s.id)) return s
          return {
            ...s,
            categoryId: meta.id,
            accent: meta.accent,
            subcategoryId: resolvedSub,
          }
        }),
      }))
    },
    [updateStore],
  )

  const addCategory = useCallback(
    (name: string) => {
      const trimmed = name.trim()
      if (!trimmed) return null
      if (store.categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
        return null
      }
      const category: TasteCategory = {
        id: generateId(),
        name: trimmed,
        accent: nextCategoryAccent(store.categories),
        youtube: trimmed.toLowerCase() === 'music',
        subcategories: [],
      }
      updateStore((prev) => ({ ...prev, categories: [...prev.categories, category] }))
      return category
    },
    [updateStore],
  )

  const renameCategory = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim()
      if (!trimmed) return
      if (
        store.categories.some(
          (c) => c.id !== id && c.name.toLowerCase() === trimmed.toLowerCase(),
        )
      ) {
        return
      }
      updateStore((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id
            ? {
                ...c,
                name: trimmed,
                youtube: c.youtube || trimmed.toLowerCase() === 'music',
              }
            : c,
        ),
      }))
    },
    [updateStore],
  )

  const deleteCategory = useCallback(
    (id: string) => {
      if (store.categories.length <= 1) return
      const fallback =
        store.categories.find((c) => c.id !== id)?.id ?? store.categories[0]!.id
      const nextCategories = store.categories.filter((c) => c.id !== id)
      const fallbackMeta = tasteCategoryMeta(nextCategories, fallback)
      updateStore((prev) => ({
        ...prev,
        categories: nextCategories,
        stickers: prev.stickers.map((s) =>
          s.categoryId === id
            ? {
                ...s,
                categoryId: fallbackMeta.id,
                subcategoryId: '',
                accent: fallbackMeta.accent,
              }
            : s,
        ),
      }))
      if (kindFilter === id) setKindFilter('all')
    },
    [updateStore, kindFilter, setKindFilter],
  )

  const moveCategoryIntoCategory = useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId || store.categories.length <= 1) return false
      const source = store.categories.find((c) => c.id === sourceId)
      const target = store.categories.find((c) => c.id === targetId)
      if (!source || !target) return false

      const sourceNameLower = source.name.trim().toLowerCase()
      let parentSub =
        target.subcategories.find((s) => s.name.trim().toLowerCase() === sourceNameLower) ??
        ({ id: generateId(), name: source.name.trim() } as TasteSubcategory)

      let nextTargetSubs = [...target.subcategories]
      if (!nextTargetSubs.some((s) => s.id === parentSub.id)) {
        nextTargetSubs.push(parentSub)
      }

      const subIdMap = new Map<string, string>()
      for (const srcSub of source.subcategories) {
        const srcNameLower = srcSub.name.trim().toLowerCase()
        const existing = nextTargetSubs.find(
          (s) => s.name.trim().toLowerCase() === srcNameLower,
        )
        if (existing) {
          subIdMap.set(srcSub.id, existing.id)
        } else {
          const merged: TasteSubcategory = { id: generateId(), name: srcSub.name.trim() }
          nextTargetSubs.push(merged)
          subIdMap.set(srcSub.id, merged.id)
        }
      }

      const parentSubId = parentSub.id
      const targetMeta = tasteCategoryMeta(store.categories, targetId)

      const nextCategories = store.categories
        .filter((c) => c.id !== sourceId)
        .map((c) => (c.id === targetId ? { ...c, subcategories: nextTargetSubs } : c))

      const nextStickers = store.stickers.map((s) => {
        if (s.categoryId !== sourceId) return s
        const subId = s.subcategoryId
          ? (subIdMap.get(s.subcategoryId) ?? parentSubId)
          : parentSubId
        return {
          ...s,
          categoryId: targetId,
          subcategoryId: subId,
          accent: targetMeta.accent,
        }
      })

      updateStore((prev) => ({ ...prev, categories: nextCategories, stickers: nextStickers }))

      if (kindFilter === sourceId) {
        setKindFilter(targetId)
        setSubFilter(parentSubId)
      }

      return true
    },
    [updateStore, kindFilter, setKindFilter, setSubFilter],
  )

  const addSubcategory = useCallback(
    (categoryId: string, name: string) => {
      const trimmed = name.trim()
      if (!trimmed) return null
      const category = store.categories.find((c) => c.id === categoryId)
      if (!category) return null
      if (category.subcategories.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
        return null
      }
      const sub: TasteSubcategory = { id: generateId(), name: trimmed }
      updateStore((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === categoryId ? { ...c, subcategories: [...c.subcategories, sub] } : c,
        ),
      }))
      return sub
    },
    [updateStore],
  )

  const renameSubcategory = useCallback(
    (categoryId: string, subcategoryId: string, name: string) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const category = store.categories.find((c) => c.id === categoryId)
      if (!category) return
      if (
        category.subcategories.some(
          (s) => s.id !== subcategoryId && s.name.toLowerCase() === trimmed.toLowerCase(),
        )
      ) {
        return
      }
      updateStore((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === categoryId
            ? {
                ...c,
                subcategories: c.subcategories.map((s) =>
                  s.id === subcategoryId ? { ...s, name: trimmed } : s,
                ),
              }
            : c,
        ),
      }))
    },
    [updateStore],
  )

  const deleteSubcategory = useCallback(
    (categoryId: string, subcategoryId: string) => {
      updateStore((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === categoryId
            ? {
                ...c,
                subcategories: c.subcategories.filter((s) => s.id !== subcategoryId),
              }
            : c,
        ),
        stickers: prev.stickers.map((s) =>
          s.categoryId === categoryId && s.subcategoryId === subcategoryId
            ? { ...s, subcategoryId: '' }
            : s,
        ),
      }))
      if (subFilter === subcategoryId) setSubFilter('all')
    },
    [updateStore, subFilter],
  )

  const setMonthBackground = useCallback(
    (key: string, dataUrl: string) => {
      if (!key || !dataUrl) return
      updateStore((prev) => ({
        ...prev,
        monthBackgrounds: { ...prev.monthBackgrounds, [key]: dataUrl },
      }))
    },
    [updateStore],
  )

  const clearMonthBackground = useCallback(
    (key: string) => {
      updateStore((prev) => {
        if (!key || !prev.monthBackgrounds[key]) return prev
        const next = { ...prev.monthBackgrounds }
        delete next[key]
        return { ...prev, monthBackgrounds: next }
      })
    },
    [updateStore],
  )

  const setViewMonth = useCallback((year: number, month: number) => {
    setViewMonthState({ year, month })
  }, [])

  const exportBackup = useCallback(() => {
    const json = exportTasteBackupJson(userId, store)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `taste-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [store, userId])

  const importBackup = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const raw = await file.text()
        const imported = importTasteBackupJson(raw)
        if (!imported) return false
        const next = normalizeStore(imported)
        await saveTasteStore(userId, next)
        setStore(next)
        setCloudEmpty(await isTasteCloudEmpty(userId))
        return true
      } catch (e) {
        console.error('[taste] import backup failed', e)
        return false
      }
    },
    [userId],
  )

  return {
    loading,
    syncing,
    syncError,
    cloudEmpty,
    stickers: store.stickers,
    categories: store.categories,
    year: viewMonth.year,
    month: viewMonth.month,
    monthKey,
    backgroundUrl,
    hasCustomBackground,
    setViewMonth,
    browseMode,
    setBrowseMode,
    kindFilter,
    setKindFilter,
    subFilter,
    setSubFilter,
    visibleStickers,
    monthCount,
    addSticker,
    updateSticker,
    getSticker,
    saveNow,
    deleteSticker,
    deleteStickers,
    updateStickersCategory,
    addCategory,
    renameCategory,
    deleteCategory,
    moveCategoryIntoCategory,
    addSubcategory,
    renameSubcategory,
    deleteSubcategory,
    setMonthBackground,
    clearMonthBackground,
    reloadFromCloud,
    exportBackup,
    importBackup,
  }
}
