import { useEffect, useState } from 'react'
import { Crown } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useTasteBest } from '../hooks/useTasteBest'
import { fetchTasteStoreCloudRaw } from '../lib/tasteCloud'
import { ensureTasteStoreHydrated } from '../lib/tasteMedia'
import { loadTasteStoreLocalRow } from '../lib/tasteStorage'
import { isSupabaseConfigured } from '../lib/supabase'
import { tasteCategoryMeta, type TasteStore } from '../types/taste'
import { TastePicture } from './TastePicture'

/** Read-only: loads just the picked cards and never writes to the taste store. */
async function loadPicked(userId: string, ids: string[]): Promise<TasteStore | null> {
  const wanted = new Set(ids)
  const only = (store: TasteStore): TasteStore => ({
    ...store,
    stickers: store.stickers.filter((s) => wanted.has(s.id)),
    monthBackgrounds: {},
  })
  const row = await loadTasteStoreLocalRow(userId)
  let found = row ? only(row.store) : null
  if (isSupabaseConfigured && (found?.stickers.length ?? 0) < wanted.size) {
    const cloud = await fetchTasteStoreCloudRaw(userId).catch(() => null)
    if (cloud) found = only(cloud)
  }
  return found ? ensureTasteStoreHydrated(userId, found) : null
}

export function MailboxBest({ year, onOpenTaste }: { year: number; onOpenTaste: () => void }) {
  const { user } = useAuth()
  const best = useTasteBest()
  const [store, setStore] = useState<TasteStore | null>(null)
  const picks = best.picksFor(year)
  const idKey = picks
    .map((p) => p.stickerId)
    .sort()
    .join('|')

  useEffect(() => {
    if (!idKey) return
    let cancelled = false
    void loadPicked(user.id, idKey.split('|'))
      .then((s) => {
        if (!cancelled) setStore(s)
      })
      .catch((e) => console.warn('[mailbox] best picks failed to load', e))
    return () => {
      cancelled = true
    }
  }, [user.id, idKey])

  const cards = picks.flatMap((pick) => {
    const sticker = store?.stickers.find((s) => s.id === pick.stickerId)
    return sticker && store
      ? [{ pick, sticker, category: tasteCategoryMeta(store.categories, sticker.categoryId) }]
      : []
  })

  if (picks.length === 0)
    return best.loading ? null : (
      <button
        type="button"
        onClick={onOpenTaste}
        className="mb-5 flex min-h-[60px] w-full items-center justify-between gap-4 rounded-[22px] bg-white px-5 text-left text-[17px] sm:px-7"
      >
        <span className="font-semibold">Best of {year}</span>
        <span className="text-[15px] text-[#0066cc]">Choose in Taste</span>
      </button>
    )

  return (
    <section aria-label={`Best of ${year}`} className="mb-5 rounded-[22px] bg-white py-5 sm:py-6">
      <div className="mb-4 flex items-baseline justify-between gap-4 px-5 sm:px-7">
        <h2 className="text-[20px] font-semibold tracking-[-0.015em]">Best of {year}</h2>
        <button type="button" onClick={onOpenTaste} className="-my-2 py-2 text-[15px] text-[#0066cc]">
          Open in Taste
        </button>
      </div>
      <ul className="flex snap-x gap-4 overflow-x-auto px-5 pb-1 [scroll-padding:20px] [scrollbar-width:none] sm:px-7">
        {cards.map(({ pick, sticker, category }) => (
          <li key={sticker.id} className="w-[132px] shrink-0 snap-start sm:w-[150px]">
            <div className="relative aspect-square overflow-hidden rounded-[16px] bg-[#f5f5f7]">
              <TastePicture sticker={sticker} category={category} />
              {(pick.overallWinner || pick.categoryWinner) && (
                <span
                  className={`absolute left-2 top-2 flex h-8 w-8 items-center justify-center rounded-full ${
                    pick.overallWinner ? 'bg-[#1d1d1f] text-[#ffd60a]' : 'bg-white text-[#1d1d1f]'
                  }`}
                >
                  <Crown size={16} fill="currentColor" aria-hidden />
                </span>
              )}
            </div>
            <p className="mt-2 line-clamp-2 text-[15px] font-medium leading-snug">{sticker.title}</p>
            <p className="mt-0.5 text-[14px] text-[#6e6e73]">
              {pick.overallWinner
                ? `Winner of ${year}`
                : pick.categoryWinner
                  ? `Best ${category.name}`
                  : category.name}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
