import { useState } from 'react'
import { ChevronDown, Star } from 'lucide-react'
import { listColour } from './look'
import { useWishPage } from './page'
import { useWishes, type Wish } from './useWishes'

export function MemoriesTab() {
  const { wishes, lists } = useWishes()
  const { open } = useWishPage()
  const [only, setOnly] = useState('')
  const listOf = new Map(lists.map((l) => [l.id, l]))
  const done = wishes
    .filter((w) => w.doneAt)
    .sort((a, b) => b.doneAt!.localeCompare(a.doneAt!))
  const counts = new Map<string, number>()
  for (const w of done) counts.set(w.listId, (counts.get(w.listId) ?? 0) + 1)
  const shown = only ? done.filter((w) => w.listId === only) : done

  const months: { label: string; wishes: Wish[] }[] = []
  for (const w of shown) {
    const label = new Date(w.doneAt!).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    })
    if (months.at(-1)?.label === label) months.at(-1)!.wishes.push(w)
    else months.push({ label, wishes: [w] })
  }

  if (done.length === 0)
    return (
      <p className="py-20 text-center text-[17px] text-[#6e6e73]">
        Tick something off and it will live here.
      </p>
    )
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="px-1 text-[17px] text-[#6e6e73]">
          {shown.length} {shown.length === 1 ? 'wish' : 'wishes'} come true
        </p>
        {counts.size > 1 && (
          <span className="relative flex min-h-11 max-w-full items-center gap-2 rounded-full bg-white pl-4 pr-3.5 text-[15px] focus-within:shadow-[0_0_0_2px_#0071e3]">
            <span aria-hidden className="truncate">
              {only ? `${listOf.get(only)?.emoji} ${listOf.get(only)?.title}` : 'Every list'}
            </span>
            <ChevronDown size={16} className="shrink-0 text-[#6e6e73]" aria-hidden />
            <select
              aria-label="Show memories from"
              value={only}
              onChange={(e) => setOnly(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0"
            >
              <option value="">Every list ({done.length})</option>
              {lists
                .filter((l) => counts.has(l.id))
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.emoji} {l.title} ({counts.get(l.id)})
                  </option>
                ))}
            </select>
          </span>
        )}
      </div>
      {months.map((m) => (
        <section key={m.label} aria-label={m.label} className="mt-9">
          <h2 className="px-1 text-[22px] font-semibold tracking-[-0.015em]">{m.label}</h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
            {m.wishes.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => open(w.id)} className="w-full text-left">
                  {w.photo ? (
                    <img
                      src={w.photo}
                      alt=""
                      loading="lazy"
                      className="aspect-square w-full rounded-[20px] bg-white object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="flex aspect-square w-full items-center justify-center rounded-[20px] text-[44px]"
                      style={{ backgroundColor: listColour(w.listId) }}
                    >
                      {listOf.get(w.listId)?.emoji}
                    </span>
                  )}
                  <span className="mt-2 line-clamp-2 text-[15px] font-medium leading-snug">
                    {w.title}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2 text-[13px] text-[#6e6e73]">
                    {new Date(w.doneAt!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    {w.rating && (
                      <span
                        aria-label={`${w.rating} out of 5`}
                        className="flex items-center gap-1 tabular-nums"
                      >
                        <Star size={12} className="fill-current" aria-hidden />
                        {w.rating}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
