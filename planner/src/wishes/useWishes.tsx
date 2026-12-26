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
import { useAuth } from '../hooks/useAuth'
import { everyRow } from '../lib/everyRow'
import { supabase } from '../lib/supabase'
import collections from './collections.json'
import { smallPhoto } from './photo'
import type { Plan } from './plan'

/** Where bucket list wishes live when they have no category of their own. */
export const BUCKET = 'bucket'

export interface WishList {
  id: string
  title: string
  emoji: string
  /** An address that can be shown. */
  cover: string | null
  /** A ready-made collection: its name and its own entries are fixed. */
  ready: boolean
  position: number
  asideAt: string | null
  total: number
  done: number
}

export interface Wish {
  id: string
  listId: string
  title: string
  note: string
  /** Part of a ready-made collection. */
  ready: boolean
  seasons: string[]
  /** What it looks like, before it is done. */
  picture: string | null
  /** On the bucket list, whichever category it is in. */
  bucket: boolean
  plan: Plan
  doneAt: string | null
  /** A photo of having done it. */
  photo: string | null
  thoughts: string
  rating: number | null
  asideAt: string | null
  snoozedUntil: string | null
  createdAt: string
}

interface ListRow {
  id: string
  title: string
  emoji: string
  cover: string | null
  position: number
  aside_at: string | null
  hidden: boolean
  created_at: string
}

interface ItemRow {
  id: string
  list_id: string
  title: string
  note: string
  picture: string | null
  bucket: boolean
  plan: string | null
  done_at: string | null
  photo: string | null
  thoughts: string
  rating: number | null
  aside_at: string | null
  hidden: boolean
  snoozed_until: string | null
  created_at: string
}

export type WishPatch = Partial<
  Pick<
    Wish,
    'title' | 'note' | 'listId' | 'bucket' | 'plan' | 'doneAt' | 'thoughts' | 'rating' | 'asideAt' | 'snoozedUntil'
  >
>
export type ListPatch = Partial<Pick<WishList, 'title' | 'emoji' | 'position' | 'asideAt'>>
export type Slot = 'photo' | 'picture'

type Collection = { id: string; title: string; emoji: string; items: (string | string[])[][] }
const READY = collections as Collection[]
const readyIds = new Set(READY.map((c) => c.id))

const BUCKETS = 'wish-photos'
const DAY = 86_400
const isAddress = (path: string) => /^https?:/.test(path)

function useWishStore() {
  const { user } = useAuth()
  const userId = user.id
  const [listRows, setListRows] = useState(new Map<string, ListRow>())
  const [itemRows, setItemRows] = useState(new Map<string, ItemRow>())
  /** Storage path to an address that can be shown. */
  const [addresses, setAddresses] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [unsaved, setUnsaved] = useState(false)
  const listsRef = useRef(listRows)
  const itemsRef = useRef(itemRows)
  const writes = useRef<(() => PromiseLike<{ error: unknown }>)[]>([])
  const writing = useRef(false)

  const applyLists = (next: Map<string, ListRow>) => setListRows((listsRef.current = next))
  const applyItems = (next: Map<string, ItemRow>) => setItemRows((itemsRef.current = next))

  /** Runs the waiting writes in order; a failed one stays first in line for "Try again". */
  const sync = useCallback(async () => {
    if (writing.current) return
    writing.current = true
    try {
      while (writes.current.length) {
        const { error } = await writes.current[0]()
        if (error) throw error
        writes.current.shift()
      }
      setUnsaved(false)
    } catch (e) {
      console.error('[wishes] save failed', e)
      setUnsaved(true)
    } finally {
      writing.current = false
    }
  }, [])
  const queue = useCallback(
    (write: () => PromiseLike<{ error: unknown }>) => {
      writes.current.push(write)
      void sync()
    },
    [sync],
  )

  const sign = useCallback(async (paths: string[]) => {
    const own = paths.filter((p) => !isAddress(p))
    if (!own.length) return
    const { data } = await supabase.storage.from(BUCKETS).createSignedUrls(own, DAY)
    setAddresses((prev) => ({
      ...prev,
      ...Object.fromEntries(
        (data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])),
      ),
    }))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [lists, items] = await Promise.all([
        everyRow<ListRow>((from, to) =>
          supabase.from('wish_lists').select('*').eq('user_id', userId).order('id').range(from, to),
        ),
        everyRow<ItemRow>((from, to) =>
          supabase.from('wish_items').select('*').eq('user_id', userId).order('id').range(from, to),
        ),
      ])
      applyLists(new Map(lists.map((l) => [l.id, l])))
      applyItems(new Map(items.map((i) => [i.id, i])))
      setLoadFailed(false)
      void sign([
        ...lists.flatMap((l) => l.cover ?? []),
        ...items.flatMap((i) => [i.photo, i.picture].filter((p): p is string => !!p)),
      ])
    } catch (e) {
      console.error('[wishes] load failed', e)
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
  }, [sign, userId])
  useEffect(() => {
    void load()
  }, [load])

  const saveList = useCallback(
    (row: ListRow) => {
      applyLists(new Map(listsRef.current).set(row.id, row))
      queue(() => supabase.from('wish_lists').upsert({ ...row, user_id: userId }))
    },
    [queue, userId],
  )
  const saveItem = useCallback(
    (row: ItemRow) => {
      applyItems(new Map(itemsRef.current).set(row.id, row))
      queue(() => supabase.from('wish_items').upsert({ ...row, user_id: userId }))
    },
    [queue, userId],
  )

  const listRow = (id: string): ListRow =>
    listsRef.current.get(id) ?? {
      id,
      title: '',
      emoji: id === BUCKET ? '⭐' : '',
      cover: null,
      position: READY.findIndex((c) => c.id === id),
      aside_at: null,
      hidden: false,
      created_at: new Date().toISOString(),
    }
  const itemRow = (id: string): ItemRow =>
    itemsRef.current.get(id) ?? {
      id,
      list_id: id.split(':')[1] ?? BUCKET,
      title: '',
      note: '',
      picture: null,
      bucket: false,
      plan: null,
      done_at: null,
      photo: null,
      thoughts: '',
      rating: null,
      aside_at: null,
      hidden: false,
      snoozed_until: null,
      created_at: new Date().toISOString(),
    }

  const update = useCallback(
    (id: string, patch: WishPatch) => {
      const { listId, doneAt, asideAt, snoozedUntil, ...same } = patch
      saveItem({
        ...itemRow(id),
        ...same,
        ...(listId !== undefined && { list_id: listId }),
        ...(doneAt !== undefined && { done_at: doneAt }),
        ...(asideAt !== undefined && { aside_at: asideAt }),
        ...(snoozedUntil !== undefined && { snoozed_until: snoozedUntil }),
      })
    },
    [saveItem],
  )

  const add = useCallback(
    (wish: { listId: string; title: string; note?: string; bucket?: boolean; plan?: Plan }): string => {
      const id = crypto.randomUUID()
      saveItem({
        ...itemRow(id),
        list_id: wish.listId,
        title: wish.title,
        note: wish.note ?? '',
        bucket: wish.bucket ?? wish.listId === BUCKET,
        plan: wish.plan ?? null,
      })
      return id
    },
    [saveItem],
  )

  const remove = useCallback(
    (id: string) => {
      if (id.startsWith('c:')) return saveItem({ ...itemRow(id), hidden: true })
      const row = itemsRef.current.get(id)
      const next = new Map(itemsRef.current)
      next.delete(id)
      applyItems(next)
      queue(() => supabase.from('wish_items').delete().match({ user_id: userId, id }))
      const files = [row?.photo, row?.picture].filter((p): p is string => !!p && !isAddress(p))
      if (files.length) queue(() => supabase.storage.from(BUCKETS).remove(files))
    },
    [queue, saveItem, userId],
  )

  const updateList = useCallback(
    (id: string, patch: ListPatch) => {
      const { asideAt, ...same } = patch
      saveList({ ...listRow(id), ...same, ...(asideAt !== undefined && { aside_at: asideAt }) })
    },
    [saveList],
  )

  const addList = useCallback(
    (title: string, emoji: string): string => {
      const id = crypto.randomUUID()
      const own = [...listsRef.current.values()].filter((l) => !readyIds.has(l.id))
      saveList({
        ...listRow(id),
        title,
        emoji,
        position: Math.min(0, ...own.map((l) => l.position)) - 1,
      })
      return id
    },
    [saveList],
  )

  const removeList = useCallback(
    (id: string) => {
      if (readyIds.has(id)) return saveList({ ...listRow(id), hidden: true })
      for (const w of [...itemsRef.current.values()]) if (w.list_id === id) remove(w.id)
      const next = new Map(listsRef.current)
      next.delete(id)
      applyLists(next)
      queue(() => supabase.from('wish_lists').delete().match({ user_id: userId, id }))
    },
    [queue, remove, saveList, userId],
  )

  const upload = useCallback(
    async (name: string, file: Blob): Promise<string> => {
      const blob = await smallPhoto(file)
      const path = `${userId}/${name.replace(/[^\w-]+/g, '_')}-${Date.now()}.jpg`
      setAddresses((prev) => ({ ...prev, [path]: URL.createObjectURL(blob) }))
      queue(() =>
        supabase.storage
          .from(BUCKETS)
          .upload(path, blob, { contentType: 'image/jpeg', upsert: true }),
      )
      return path
    },
    [queue, userId],
  )
  const dropFile = useCallback(
    (path: string | null | undefined) => {
      if (path && !isAddress(path)) queue(() => supabase.storage.from(BUCKETS).remove([path]))
    },
    [queue],
  )

  /** Fails only when the picture cannot be read; saving itself is retried like any change. */
  const setPhoto = useCallback(
    async (id: string, slot: Slot, file: Blob | null) => {
      const path = file ? await upload(`${id}-${slot}`, file) : null
      const row = itemRow(id)
      saveItem({ ...row, [slot]: path })
      dropFile(row[slot])
    },
    [dropFile, saveItem, upload],
  )
  const setCover = useCallback(
    async (id: string, file: Blob | null) => {
      const path = file ? await upload(`list-${id}`, file) : null
      const row = listRow(id)
      saveList({ ...row, cover: path })
      dropFile(row.cover)
    },
    [dropFile, saveList, upload],
  )

  // Photos that still live in the old Wishlist app are brought over once, quietly.
  const moving = useRef(false)
  useEffect(() => {
    if (loading || moving.current) return
    const old = [...itemsRef.current.values()].flatMap((r) =>
      (['photo', 'picture'] as const).flatMap((slot) => {
        const from = r[slot]
        return from && isAddress(from) ? [{ id: r.id, slot, from }] : []
      }),
    )
    const covers = [...listsRef.current.values()].flatMap((l) =>
      l.cover && isAddress(l.cover) ? [{ id: l.id, from: l.cover }] : [],
    )
    if (!old.length && !covers.length) return
    moving.current = true
    void (async () => {
      const copy = async (name: string, from: string) => {
        const res = await fetch(from)
        if (!res.ok) throw new Error(`photo ${res.status}`)
        const blob = await smallPhoto(await res.blob())
        const path = `${userId}/${name.replace(/[^\w-]+/g, '_')}-${Date.now()}.jpg`
        const { error } = await supabase.storage
          .from(BUCKETS)
          .upload(path, blob, { contentType: 'image/jpeg', upsert: true })
        if (error) throw error
        await sign([path])
        return path
      }
      for (const { id, slot, from } of old)
        try {
          const path = await copy(`${id}-${slot}`, from)
          const row = itemsRef.current.get(id)
          if (row && row[slot] === from) saveItem({ ...row, [slot]: path })
        } catch (e) {
          console.warn('[wishes] old photo stays where it is', e)
        }
      for (const { id, from } of covers)
        try {
          const path = await copy(`list-${id}`, from)
          const row = listsRef.current.get(id)
          if (row && row.cover === from) saveList({ ...row, cover: path })
        } catch (e) {
          console.warn('[wishes] old cover stays where it is', e)
        }
    })()
  }, [loading, saveItem, saveList, sign, userId])

  const everyWish = useMemo((): Wish[] => {
    const show = (path: string | null) =>
      path ? (isAddress(path) ? path : (addresses[path] ?? null)) : null
    const from = (r: ItemRow | undefined, base: Partial<Wish>): Wish => ({
      id: r?.id ?? '',
      listId: r?.list_id ?? BUCKET,
      title: r?.title ?? '',
      note: r?.note ?? '',
      ready: false,
      seasons: [],
      picture: show(r?.picture ?? null),
      bucket: r?.bucket || r?.list_id === BUCKET,
      plan: r?.plan ?? null,
      doneAt: r?.done_at ?? null,
      photo: show(r?.photo ?? null),
      thoughts: r?.thoughts ?? '',
      rating: r?.rating ?? null,
      asideAt: r?.aside_at ?? null,
      snoozedUntil: r?.snoozed_until ?? null,
      createdAt: r?.created_at ?? '',
      ...base,
    })
    const own = [...itemRows.values()]
      .filter((r) => !r.id.startsWith('c:') && !r.hidden)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((r) => from(r, {}))
    const ready = READY.flatMap((c) =>
      c.items.flatMap(([key, title, note, seasons]) => {
        const id = `c:${c.id}:${key as string}`
        const row = itemRows.get(id)
        if (row?.hidden) return []
        return [
          from(row, {
            id,
            listId: c.id,
            title: title as string,
            note: note as string,
            ready: true,
            seasons: (seasons as string[] | undefined) ?? [],
          }),
        ]
      }),
    )
    return [...own, ...ready]
  }, [addresses, itemRows])

  const everyList = useMemo((): WishList[] => {
    const total = new Map<string, [number, number]>()
    for (const w of everyWish) {
      if (w.asideAt) continue
      const [n, d] = total.get(w.listId) ?? [0, 0]
      total.set(w.listId, [n + 1, d + (w.doneAt ? 1 : 0)])
    }
    const make = (id: string, base: { title: string; emoji: string; position: number }) => {
      const r = listRows.get(id)
      const cover = r?.cover ?? null
      return {
        id,
        title: r?.title || base.title,
        emoji: r?.emoji || base.emoji,
        cover: cover ? (isAddress(cover) ? cover : (addresses[cover] ?? null)) : null,
        ready: readyIds.has(id),
        position: r?.position ?? base.position,
        asideAt: r?.aside_at ?? null,
        total: total.get(id)?.[0] ?? 0,
        done: total.get(id)?.[1] ?? 0,
      }
    }
    const own = [...listRows.values()]
      .filter((r) => !readyIds.has(r.id) && r.id !== BUCKET && !r.hidden)
      .map((r) => make(r.id, { title: '', emoji: '📝', position: 0 }))
      .sort((a, b) => a.position - b.position || a.title.localeCompare(b.title))
    const ready = READY.filter((c) => !listRows.get(c.id)?.hidden)
      .map((c, i) => make(c.id, { title: c.title, emoji: c.emoji, position: i }))
      .sort((a, b) => a.position - b.position)
    return [make(BUCKET, { title: 'No category', emoji: '⭐', position: -Infinity }), ...own, ...ready]
  }, [addresses, everyWish, listRows])

  const lists = useMemo(() => everyList.filter((l) => !l.asideAt), [everyList])
  const wishes = useMemo(() => {
    const open = new Set(lists.map((l) => l.id))
    return everyWish.filter((w) => !w.asideAt && open.has(w.listId))
  }, [everyWish, lists])
  const asideLists = useMemo(() => everyList.filter((l) => l.asideAt), [everyList])
  const asideWishes = useMemo(() => everyWish.filter((w) => w.asideAt), [everyWish])

  return {
    loading,
    loadFailed,
    unsaved,
    reload: load,
    retry: sync,
    lists,
    wishes,
    asideLists,
    asideWishes,
    add,
    update,
    remove,
    setPhoto,
    addList,
    updateList,
    removeList,
    setCover,
  }
}

type Wishes = ReturnType<typeof useWishStore>
const Context = createContext<Wishes | null>(null)

export function WishesProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useWishStore()}>{children}</Context.Provider>
}

export function useWishes(): Wishes {
  const value = useContext(Context)
  if (!value) throw new Error('useWishes must be used within WishesProvider')
  return value
}
