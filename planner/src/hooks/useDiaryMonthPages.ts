import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

/** One full-page picture per month, stored as {user}/month-pages/YYYY-MM.jpg in private storage. */
const BUCKET = 'diary-v2-media'
const FOLDER = 'month-pages'
const URL_TTL_SEC = 60 * 60 * 24
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

export const monthPageKey = (year: number, month: number) =>
  `${year}-${String(month + 1).padStart(2, '0')}`

export function useDiaryMonthPages() {
  const { user } = useAuth()
  const dir = `${user.id}/${FOLDER}`
  /** month key -> signed picture address */
  const [pages, setPages] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) return
    const bucket = supabase.storage.from(BUCKET)
    const { data: files, error: e } = await bucket.list(dir, { limit: 1000 })
    if (e) throw e
    const names = (files ?? []).map((f) => f.name).filter((n) => /^\d{4}-\d{2}\.jpg$/.test(n))
    if (!names.length) {
      setPages({})
      return
    }
    const { data: urls, error: e2 } = await bucket.createSignedUrls(
      names.map((n) => `${dir}/${n}`),
      URL_TTL_SEC,
    )
    if (e2) throw e2
    setPages(
      Object.fromEntries(
        (urls ?? []).flatMap((u, i) => (u.signedUrl ? [[names[i]!.slice(0, 7), u.signedUrl]] : [])),
      ),
    )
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
    (key: string, file: File) => {
      if (!TYPES.includes(file.type)) {
        setError('Use a JPG, PNG or WebP picture. For a PDF, export the page as an image first.')
        return Promise.resolve(false)
      }
      return run(async () => {
        const { error: e } = await supabase.storage
          .from(BUCKET)
          .upload(`${dir}/${key}.jpg`, file, { upsert: true, contentType: file.type })
        if (e) throw e
      }, 'The page was not saved. Check your connection and try again.')
    },
    [dir, run],
  )

  const remove = useCallback(
    (key: string) =>
      run(async () => {
        const { error: e } = await supabase.storage.from(BUCKET).remove([`${dir}/${key}.jpg`])
        if (e) throw e
      }, 'The page was not removed. Check your connection and try again.'),
    [dir, run],
  )

  return { pages, busy, error, upload, remove }
}
