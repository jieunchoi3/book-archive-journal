import { useState } from 'react'
import { Plus, Shuffle } from 'lucide-react'
import { todayKey } from '../types/compass'
import { QuickAdd } from './QuickAdd'
import { WishRow } from './WishRow'
import { useIdeas } from './ideas'
import { listColour } from './look'
import { isThisMonth, planLabel, thisMonth, thisYear, type Plan } from './plan'
import { useWishPage } from './page'
import { BUCKET, useWishes, type Wish } from './useWishes'

const DONE = 'done'
/** Months sort before the rest of their year; someday comes last. */
const order = (key: string) =>
  key === 'month' ? '0' : key === 'someday' ? '9' : key.length === 7 ? key : `${key}-99`
const groupOf = (plan: Plan) => (isThisMonth(plan) ? 'month' : (plan ?? 'someday'))

export function BucketTab() {
  const { lists, wishes } = useWishes()
  const { open, say } = useWishPage()
  const { update } = useWishes()
  const { ideas, shuffle, notNow } = useIdeas()
  const [show, setShow] = useState('all')
  const listOf = new Map(lists.map((l) => [l.id, l]))

  // The bucket list itself, plus anything from another list that has a time.
  const all = wishes.filter((w) => w.listId === BUCKET || (w.plan && !w.doneAt))
  const todo = all.filter((w) => !w.doneAt)
  const done = wishes
    .filter((w) => w.doneAt && (w.listId === BUCKET || w.doneAt.startsWith(thisYear())))
    .sort((a, b) => b.doneAt!.localeCompare(a.doneAt!))

  const groups = new Map<string, Wish[]>()
  for (const w of todo) {
    const key = groupOf(w.plan)
    groups.set(key, [...(groups.get(key) ?? []), w])
  }
  /** A year holds its months too. */
  const inFilter = (key: string) =>
    show === 'all' ||
    key === show ||
    (show.length === 4 && (key.startsWith(show) || (key === 'month' && show === thisYear())))
  const keys = [...groups.keys()].sort((a, b) => order(a).localeCompare(order(b)))
  const shown = keys.filter(inFilter)
  const years = [
    ...new Set([thisYear(), ...keys.flatMap((k) => (/^\d/.test(k) ? [k.slice(0, 4)] : []))]),
  ].sort()
  const count = (key: string) =>
    keys
      .filter((k) => k === key || (key.length === 4 && (k.startsWith(key) || (k === 'month' && key === thisYear()))))
      .reduce((n, k) => n + groups.get(k)!.length, 0)
  const filters = [
    { id: 'all', label: 'Everything' },
    { id: 'month', label: 'This month' },
    ...years.map((y) => ({ id: y, label: y })),
    { id: 'someday', label: 'Someday' },
    { id: DONE, label: 'Done' },
  ].filter((f) => f.id === 'all' || (f.id === DONE ? done.length : count(f.id)) > 0)

  const label = (key: string) =>
    key === 'month'
      ? new Date(`${todayKey()}T12:00`).toLocaleDateString('en-GB', { month: 'long' })
      : key === 'someday'
        ? 'Someday'
        : planLabel(key)
  const detail = (w: Wish) => {
    const l = listOf.get(w.listId)
    return w.listId === BUCKET ? undefined : l && `${l.emoji} ${l.title}`
  }
  const startPlan: Plan = show === 'month' ? thisMonth() : /^\d{4}$/.test(show) ? show : null

  return (
    <>
      <QuickAdd
        key={show}
        listId={BUCKET}
        startPlan={startPlan}
        placeholder={
          startPlan ? `Something for ${planLabel(startPlan).replace('This', 'this')}` : 'Something you want to do'
        }
      />
      {todo.length + done.length > 0 && (
        <div role="group" aria-label="Show" className="mt-4 flex flex-wrap gap-2">
          {filters.map((f) => {
            const n = f.id === 'all' ? 0 : f.id === DONE ? done.length : count(f.id)
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={show === f.id}
                onClick={() => setShow(f.id)}
                className={`min-h-10 rounded-full px-4 text-[15px] tabular-nums ${
                  show === f.id ? 'bg-[#1d1d1f] text-white' : 'bg-white'
                }`}
              >
                {f.label}
                {n > 0 && (
                  <span className={show === f.id ? 'text-white/70' : 'text-[#6e6e73]'}> {n}</span>
                )}
              </button>
            )
          })}
        </div>
      )}

      <div className="mt-8 gap-10 lg:grid lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          {show === DONE ? (
            <ul className="divide-y divide-[#e8e8ed] rounded-[22px] bg-white">
              {done.map((w) => (
                <WishRow key={w.id} wish={w} detail={detail(w)} />
              ))}
            </ul>
          ) : shown.length === 0 ? (
            <p className="py-14 text-center text-[17px] text-[#6e6e73]">
              Nothing here yet. Write the first thing above.
            </p>
          ) : (
            shown.map((key) => (
              <section key={key} aria-label={label(key)} className="mb-9">
                <h2 className="mb-3 px-1 text-[22px] font-semibold tracking-[-0.015em]">
                  {label(key)}{' '}
                  <span className="font-normal tabular-nums text-[#6e6e73]">
                    {groups.get(key)!.length}
                  </span>
                </h2>
                <ul className="divide-y divide-[#e8e8ed] rounded-[22px] bg-white">
                  {groups.get(key)!.map((w) => (
                    <WishRow key={w.id} wish={w} detail={detail(w)} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        {ideas.length > 0 && (
          <aside aria-label="Ideas from your lists">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.015em]">From your lists</h2>
              <button
                type="button"
                onClick={shuffle}
                className="-mr-2 -mt-2 flex min-h-11 items-center gap-2 px-2 text-[15px] text-[#0066cc]"
              >
                <Shuffle size={16} aria-hidden />
                Shuffle
              </button>
            </div>
            <ul className="mt-1 space-y-3">
              {ideas.map((w) => (
                <li
                  key={w.id}
                  className="rounded-[22px] p-5"
                  style={{ backgroundColor: listColour(w.listId) }}
                >
                  <button type="button" onClick={() => open(w.id)} className="block w-full text-left">
                    <span className="block text-[14px] text-[#1d1d1f]/75">
                      {listOf.get(w.listId)?.emoji} {listOf.get(w.listId)?.title}
                    </span>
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
    </>
  )
}
