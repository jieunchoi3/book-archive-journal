import { useState } from 'react'
import { QuickAdd } from './QuickAdd'
import { WishRow } from './WishRow'
import { thisYear, type Plan } from './plan'
import { BUCKET, useWishes, type Wish } from './useWishes'

/** Everything marked as bucket list, from any category, by year. */
export function BucketTab() {
  const { lists, wishes } = useWishes()
  const [show, setShow] = useState('all')
  const nameOf = new Map(lists.map((l) => [l.id, `${l.emoji} ${l.title}`]))
  const all = wishes.filter((w) => w.bucket)
  const done = all
    .filter((w) => w.doneAt)
    .sort((a, b) => b.doneAt!.localeCompare(a.doneAt!))

  const groups = new Map<string, Wish[]>()
  for (const w of all) {
    if (w.doneAt) continue
    const key = w.plan?.slice(0, 4) ?? 'someday'
    groups.set(key, [...(groups.get(key) ?? []), w])
  }
  const year = Number(thisYear())
  const nextYear = String(year + 1)
  const keys = [...new Set([thisYear(), nextYear, ...groups.keys()])].sort()
  const label = (key: string) =>
    key === 'someday'
      ? 'Someday'
      : key === thisYear()
        ? `This year, ${key}`
        : key === nextYear
          ? `Next year, ${key}`
          : key
  const filters = [
    { id: 'all', label: 'Everything', n: 0 },
    ...keys.map((k) => ({ id: k, label: k === 'someday' ? 'Someday' : k, n: groups.get(k)?.length ?? 0 })),
    ...(done.length ? [{ id: 'done', label: 'Done', n: done.length }] : []),
  ]
  const shown = keys.filter((k) => (show === 'all' || show === k) && groups.has(k))
  const startPlan: Plan = /^\d{4}$/.test(show) ? show : null

  const rows = (group: Wish[]) => (
    <ul className="divide-y divide-[#e8e8ed] rounded-[22px] bg-white">
      {group.map((w) => (
        <WishRow
          key={w.id}
          wish={w}
          star={false}
          detail={w.listId === BUCKET ? undefined : nameOf.get(w.listId)}
        />
      ))}
    </ul>
  )

  return (
    <div className="mx-auto max-w-[760px]">
      <QuickAdd
        key={show}
        listId={BUCKET}
        startPlan={startPlan}
        placeholder={startPlan ? `Something for ${startPlan}` : 'Add to your bucket list'}
      />
      <div role="group" aria-label="Show" className="mb-8 mt-4 flex flex-wrap gap-2">
        {filters.map((f) => (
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
            {f.n > 0 && (
              <span className={show === f.id ? 'text-white/70' : 'text-[#6e6e73]'}> {f.n}</span>
            )}
          </button>
        ))}
      </div>

      {show === 'done' ? (
        rows(done)
      ) : shown.length === 0 ? (
        <p className="py-14 text-center text-[17px] leading-relaxed text-[#6e6e73]">
          {startPlan
            ? `Nothing for ${startPlan} yet. Add it above, or choose ${startPlan} next to a wish.`
            : 'Nothing here yet. Add the first one above, or tap the star next to anything in Lists.'}
        </p>
      ) : (
        shown.map((key) => (
          <section key={key} aria-label={label(key)} className="mb-9">
            <h2 className="mb-3 px-1 text-[22px] font-semibold tracking-[-0.015em]">
              {label(key)}{' '}
              <span className="font-normal tabular-nums text-[#6e6e73]">{groups.get(key)!.length}</span>
            </h2>
            {rows(groups.get(key)!)}
          </section>
        ))
      )}
    </div>
  )
}
