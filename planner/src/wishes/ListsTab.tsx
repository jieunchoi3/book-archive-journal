import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { ListSheet } from './ListSheet'
import { WishRow } from './WishRow'
import { listColour, listCover } from './look'
import { useWishPage } from './page'
import { scoreSearchMatch } from './search'
import { BUCKET, useWishes, type WishList } from './useWishes'

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6'

export function ListsTab() {
  const { lists, wishes, updateList, asideLists, asideWishes } = useWishes()
  const { go } = useWishPage()
  const [query, setQuery] = useState('')
  const [making, setMaking] = useState(false)
  const [arranging, setArranging] = useState(false)
  const own = lists.filter((l) => !l.ready && l.id !== BUCKET)
  const ready = lists.filter((l) => l.ready)
  const aside = asideLists.length + asideWishes.length
  const searching = query.trim() !== ''

  const hits = useMemo(() => {
    if (!query.trim()) return { lists: [], wishes: [] }
    const best = <T,>(all: T[], text: (t: T) => string) =>
      all
        .map((t) => ({ t, score: scoreSearchMatch(text(t), query) }))
        .filter((h) => h.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 100)
        .map((h) => h.t)
    return {
      lists: best(lists, (l) => l.title),
      wishes: best(wishes, (w) => `${w.title} ${w.note} ${w.thoughts}`),
    }
  }, [query, lists, wishes])
  const nameOf = new Map(lists.map((l) => [l.id, `${l.emoji} ${l.title}`]))

  const shift = (group: WishList[], from: number, by: number) => {
    const next = [...group]
    const [moved] = next.splice(from, 1)
    next.splice(from + by, 0, moved)
    next.forEach((l, i) => {
      if (l.position !== i) updateList(l.id, { position: i })
    })
  }

  const grid = (group: WishList[], label: string, withNew: boolean) => (
    <ul aria-label={label} className={`mt-4 ${GRID}`}>
      {group.map((l, i) => (
        <li key={l.id}>
          <Tile list={l} cover={listCover(l, wishes)} />
          {arranging && (
            <div className="mt-2 flex gap-2">
              {([-1, 1] as const).map((by) => (
                <button
                  key={by}
                  type="button"
                  aria-label={`Move ${l.title} ${by < 0 ? 'earlier' : 'later'}`}
                  disabled={!group[i + by]}
                  onClick={() => shift(group, i, by)}
                  className="flex h-11 flex-1 items-center justify-center rounded-full bg-white disabled:text-[#d2d2d7]"
                >
                  {by < 0 ? <ChevronLeft size={19} aria-hidden /> : <ChevronRight size={19} aria-hidden />}
                </button>
              ))}
            </div>
          )}
        </li>
      ))}
      {withNew && !arranging && (
        <li>
          <button type="button" onClick={() => setMaking(true)} className="w-full text-left">
            <span className="flex aspect-[4/3] items-center justify-center rounded-[22px] bg-white text-[#6e6e73]">
              <Plus size={27} strokeWidth={1.6} aria-hidden />
            </span>
            <span className="mt-2.5 block text-[16px] font-medium">New list</span>
          </button>
        </li>
      )}
    </ul>
  )

  return (
    <>
      <label className="flex items-center gap-3 rounded-[18px] bg-white px-4 focus-within:shadow-[inset_0_0_0_2px_#0071e3]">
        <Search size={18} className="shrink-0 text-[#6e6e73]" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search every list"
          placeholder="Search every list"
          className="min-w-0 flex-1 bg-transparent py-4 text-[17px] !outline-none placeholder:text-[#6e6e73]"
        />
      </label>

      {searching ? (
        <div className="mt-8 space-y-9">
          {hits.lists.length + hits.wishes.length === 0 && (
            <p className="py-10 text-center text-[17px] text-[#6e6e73]">
              Nothing matches “{query.trim()}”.
            </p>
          )}
          {hits.lists.length > 0 && (
            <ul aria-label="Matching lists" className={GRID}>
              {hits.lists.map((l) => (
                <li key={l.id}>
                  <Tile list={l} cover={listCover(l, wishes)} />
                </li>
              ))}
            </ul>
          )}
          {hits.wishes.length > 0 && (
            <ul
              aria-label="Matching wishes"
              className="divide-y divide-[#e8e8ed] rounded-[22px] bg-white"
            >
              {hits.wishes.map((w) => (
                <WishRow key={w.id} wish={w} detail={nameOf.get(w.listId)} />
              ))}
            </ul>
          )}
        </div>
      ) : (
        <>
          <section className="mt-8">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.015em]">Mine</h2>
              <button
                type="button"
                aria-pressed={arranging}
                onClick={() => setArranging((v) => !v)}
                className="-my-2 min-h-11 text-[16px] text-[#0066cc]"
              >
                {arranging ? 'Finish' : 'Arrange'}
              </button>
            </div>
            {grid(own, 'My lists', true)}
          </section>
          {ready.length > 0 && (
            <section className="mt-12">
              <h2 className="px-1 text-[22px] font-semibold tracking-[-0.015em]">Collections</h2>
              {grid(ready, 'Collections', false)}
            </section>
          )}
          {aside > 0 && (
            <button
              type="button"
              onClick={() => go({ tab: 'lists', aside: true })}
              className="mt-12 flex min-h-14 w-full items-center justify-between rounded-[18px] bg-white px-5 text-[17px]"
            >
              Set aside
              <span className="flex items-center gap-2 tabular-nums text-[#6e6e73]">
                {aside}
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
          )}
        </>
      )}
      {making && <ListSheet onClose={() => setMaking(false)} />}
    </>
  )
}

function Tile({ list, cover }: { list: WishList; cover: string | null }) {
  const { go } = useWishPage()
  return (
    <button
      type="button"
      onClick={() => go(list.id === BUCKET ? { tab: 'bucket' } : { tab: 'lists', id: list.id })}
      className="group block w-full text-left"
    >
      <span
        className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[22px]"
        style={{ backgroundColor: listColour(list.id) }}
      >
        {cover ? (
          <img
            src={cover}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <span aria-hidden className="text-[44px]">
            {list.emoji}
          </span>
        )}
      </span>
      <span className="mt-2.5 block text-[16px] font-medium leading-snug">
        {cover && <span aria-hidden>{list.emoji} </span>}
        {list.title}
      </span>
      <span className="mt-0.5 block text-[14px] tabular-nums text-[#6e6e73]">
        {list.total ? `${list.done} of ${list.total}` : 'Empty'}
      </span>
    </button>
  )
}
