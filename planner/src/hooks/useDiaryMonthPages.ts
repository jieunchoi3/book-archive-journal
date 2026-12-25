import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

/** Full-page pictures for a month: {user}/month-pages/YYYY-MM.jpg, then YYYY-MM_2.jpg and so on. */
const BUCKET = 'diary-v2-media'
const FOLDER = 'month-pages'
const URL_TTL_SEC = 60 * 60 * 24
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

export interface DiaryMonthPicture {
  name: string
  url: string
}

const pageNumber = (name: string) => Number(name.match(/_(\d+)\.jpg$/)?.[1] ?? 1)

export const monthPageKey = (year: number, month: number) =>
  `${year}-${String(month + 1).padStart(2, '0')}`

export function useDiaryMonthPages() {
  const { user } = useAuth()
  const dir = `${user.id}/${FOLDER}`
  /** month key -> its pages in order */
  const [pages, setPages] = useState<Record<string, DiaryMonthPicture[]>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) return {}
    const bucket = supabase.storage.from(BUCKET)
    const { data: files, error: e } = await bucket.list(dir, { limit: 1000 })
    if (e) throw e
    const names = (files ?? []).map((f) => f.name).filter((n) => /^\d{4}-\d{2}(_\d+)?\.jpg$/.test(n))
    if (!names.length) {
      setPages({})
      return {}
    }
    const { data: urls, error: e2 } = await bucket.createSignedUrls(
      names.map((n) => `${dir}/${n}`),
      URL_TTL_SEC,
    )
    if (e2) throw e2
    const next: Record<string, DiaryMonthPicture[]> = {}
    ;(urls ?? []).forEach((u, i) => {
      if (u.signedUrl) (next[names[i]!.slice(0, 7)] ??= []).push({ name: names[i]!, url: u.signedUrl })
    })
    for (const list of Object.values(next)) list.sort((a, b) => pageNumber(a.name) - pageNumber(b.name))
    setPages(next)
    return next
  }, [dir])

  useEffect(() => {
    void refresh().catch((e) => {
      console.error('[diary pages] load failed', e)
      setError('Could not load your photo pages. Reload to try again.')
    })
  }, [refresh])

  const run = useCallback(
    async (work: () => Promise<void>, failed: string) => {
      setBusy(true)
      setError(null)
      try {
        await work()
        await refresh()
        return true
      } catch (e) {
        console.error('[diary pages]', e)
        setError(failed)
        return false
      } finally {
        setBusy(false)
      }
    },
    [refresh],
  )

  const upload = useCallback(
    /** A file named like 2025-04.jpg goes to that month; anything else goes to the month on screen. */
    (key: string, files: File[]) => {
      if (files.some((f) => !TYPES.includes(f.type))) {
        setError('Use a JPG, PNG or WebP picture. For a PDF, export the page as an image first.')
        return Promise.resolve(false)
      }
      return run(async () => {
        const current = await refresh()
        const last = new Map(
          Object.entries(current).map(([k, list]) => [k, Math.max(...list.map((p) => pageNumber(p.name)))]),
        )
        for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
          const month = file.name.match(/^\d{4}-(0[1-9]|1[0-2])(?!\d)/)?.[0] ?? key
          const n = (last.get(month) ?? 0) + 1
          const { error: e } = await supabase.storage
            .from(BUCKET)
            .upload(`${dir}/${month}${n > 1 ? `_${n}` : ''}.jpg`, file, { contentType: file.type })
          if (e) throw e
          last.set(month, n)
        }
      }, 'The page was not saved. Check your connection and try again.')
    },
    [dir, refresh, run],
  )

  const remove = useCallback(
    (name: string) =>
      run(async () => {
        const { error: e } = await supabase.storage.from(BUCKET).remove([`${dir}/${name}`])
        if (e) throw e
      }, 'The page was not removed. Check your connection and try again.'),
    [dir, run],
  )

  return { pages, busy, error, upload, remove }
}
