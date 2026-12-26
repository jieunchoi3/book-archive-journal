import { Plus, Shuffle } from 'lucide-react'
import { WishRow } from './WishRow'
import { useIdeas } from './ideas'
import { listColour } from './look'
import { useWishPage } from './page'
import { isThisMonth, thisMonth } from './plan'
import { BUCKET, useWishes } from './useWishes'
import { monthName } from '../components/MonthPicker'

export function MonthTab() {
  const { lists, wishes, update } = useWishes()
  const { open, say } = useWishPage()
  const { ideas, shuffle, notNow } = useIdeas()
  const listOf = new Map(lists.map((l) => [l.id, l]))
  const nameOf = (id: string) => {
    const l = listOf.get(id)
    return !l || id === BUCKET ? 'Bucket list' : `${l.emoji} ${l.title}`
  }
  const todo = wishes.filter((w) => !w.doneAt && isThisMonth(w.plan))

  return (
    <div className="gap-10 lg:grid lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-label={monthName(thisMonth())}>
        <h2 className="mb-3 px-1 text-[22px] font-semibold tracking-[-0.015em]">
          {monthName(thisMonth())}{' '}
          <span className="font-normal tabular-nums text-[#6e6e73]">{todo.length || ''}</span>
        </h2>
        {todo.length === 0 ? (
          <p className="rounded-[22px] bg-white px-6 py-12 text-center text-[17px] text-[#6e6e73]">
            Nothing chosen yet. Pick “This month” next to any wish.
          </p>
        ) : (
          <ul className="divide-y divide-[#e8e8ed] rounded-[22px] bg-white">
            {todo.map((w) => (
              <WishRow key={w.id} wish={w} detail={nameOf(w.listId)} />
            ))}
          </ul>
        )}
      </section>

      {ideas.length > 0 && (
        <aside aria-label="Ideas from your lists" className="mt-12 lg:mt-0">
          <div className="mb-3 flex items-center justify-between px-1">
            <h2 className="text-[22px] font-semibold tracking-[-0.015em]">From your lists</h2>
            <button
              type="button"
              onClick={shuffle}
              className="-my-2 -mr-2 flex min-h-11 items-center gap-2 px-2 text-[15px] text-[#0066cc]"
            >
              <Shuffle size={16} aria-hidden />
              Shuffle
            </button>
          </div>
          <ul className="space-y-3">
            {ideas.map((w) => (
              <li
                key={w.id}
                className="rounded-[22px] p-5"
                style={{ backgroundColor: listColour(w.listId) }}
              >
                <button type="button" onClick={() => open(w.id)} className="block w-full text-left">
                  <span className="block text-[14px] text-[#1d1d1f]/75">{nameOf(w.listId)}</span>
                  <span className="mt-1 block text-[19px] font-semibold leading-snug tracking-[-0.015em]">
                    {w.title}
                  </span>
                </button>
                <div className="mt-3 flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      update(w.id, { plan: thisMonth() })
                      say(`This month: ${w.title}`, {
                        label: 'Undo',
                        run: () => update(w.id, { plan: null }),
                      })
                    }}
                    className="flex min-h-11 items-center gap-1.5 rounded-full bg-white px-4 text-[15px] font-medium"
                  >
                    <Plus size={16} aria-hidden />
                    This month
                  </button>
                  <button
                    type="button"
                    onClick={() => notNow(w)}
                    className="min-h-11 text-[15px] text-[#1d1d1f]/75"
                  >
                    Not now
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  )
}
