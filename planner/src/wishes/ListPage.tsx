import { useState } from 'react'
import { ChevronLeft, Ellipsis, Search } from 'lucide-react'
import { ListSheet } from './ListSheet'
import { QuickAdd } from './QuickAdd'
import { WishRow } from './WishRow'
import { useWishPage } from './page'
import { scoreSearchMatch } from './search'
import { useWishes } from './useWishes'

export function BackToLists() {
  const { go } = useWishPage()
  return (
    <button
      type="button"
      onClick={() => go({ tab: 'lists' })}
      className="-ml-2 flex min-h-11 items-center gap-0.5 pr-3 text-[17px] text-[#0066cc]"
    >
      <ChevronLeft size={22} aria-hidden />
      Lists
    </button>
  )
}

export function ListPage({ id }: { id: string }) {
  const { lists, wishes } = useWishes()
  const list = lists.find((l) => l.id === id)
  const [show, setShow] = useState<'todo' | 'done'>('todo')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(false)
  if (!list)
    return (
      <>
        <BackToLists />
        <p className="py-16 text-center text-[17px] text-[#6e6e73]">This list isn’t here any more.</p>
      </>
    )

  const all = wishes.filter((w) => w.listId === id)
  const todo = all.filter((w) => !w.doneAt)
  const done = all
    .filter((w) => w.doneAt)
    .sort((a, b) => b.doneAt!.localeCompare(a.doneAt!))
  const rows = (show === 'done' ? done : todo).filter(
    (w) => !query.trim() || scoreSearchMatch(`${w.title} ${w.note}`, query) > 0,
  )

  return (
    <div className="mx-auto max-w-[760px]">
      <div className="flex items-center justify-between">
        <BackToLists />
        <button
          type="button"
          aria-label="List settings"
          onClick={() => setEditing(true)}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white"
        >
          <Ellipsis size={21} aria-hidden />
        </button>
      </div>
      <h1 className="mt-4 text-[32px] font-bold leading-tight tracking-[-0.022em] sm:text-[40px]">
        <span aria-hidden>{list.emoji} </span>
        {list.title}
      </h1>
      {all.length > 0 && (
        <div className="mt-4 flex items-center gap-4">
          <span
            role="progressbar"
            aria-label="Done"
            aria-valuenow={done.length}
            aria-valuemax={all.length}
            className="h-2 flex-1 overflow-hidden rounded-full bg-[#e2e2e7]"
          >
            <span
              className="block h-full rounded-full bg-[#1d1d1f] transition-[width] duration-500"
              style={{ width: `${(done.length / all.length) * 100}%` }}
            />
          </span>
          <span className="text-[15px] tabular-nums text-[#6e6e73]">
            {done.length} of {all.length}
          </span>
        </div>
      )}

      <div className="mt-6">
        <QuickAdd
          listId={id}
          placeholder="Add something"
          onAdded={() => {
            setShow('todo')
            setQuery('')
          }}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Show" className="flex gap-1 rounded-full bg-[#e8e8ed] p-1">
          {(['todo', 'done'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={show === s}
              onClick={() => setShow(s)}
              className={`min-h-9 rounded-full px-4 text-[15px] font-medium tabular-nums ${
                show === s ? 'bg-white shadow-[0_1px_4px_rgba(0,0,0,0.1)]' : 'text-[#6e6e73]'
              }`}
            >
              {s === 'todo' ? `To do ${todo.length}` : `Done ${done.length}`}
            </button>
          ))}
        </div>
        {all.length > 15 && (
          <label className="flex min-w-[170px] flex-1 items-center gap-2.5 rounded-full bg-white px-4 focus-within:shadow-[inset_0_0_0_2px_#0071e3]">
            <Search size={16} className="shrink-0 text-[#6e6e73]" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search this list"
              placeholder="Search this list"
              className="min-w-0 flex-1 bg-transparent py-2.5 text-[16px] !outline-none placeholder:text-[#6e6e73]"
            />
          </label>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="py-14 text-center text-[17px] text-[#6e6e73]">
          {query.trim()
            ? `Nothing matches “${query.trim()}”.`
            : show === 'done'
              ? 'Nothing done here yet.'
              : all.length
                ? 'All done here.'
                : 'Empty for now. Add the first thing above.'}
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-[#e8e8ed] rounded-[22px] bg-white">
          {rows.map((w) => (
            <WishRow key={w.id} wish={w} />
          ))}
        </ul>
      )}
      {editing && <ListSheet list={list} onClose={() => setEditing(false)} />}
    </div>
  )
}
