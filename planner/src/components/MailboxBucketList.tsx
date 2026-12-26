import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { useBucketList, type BucketItem } from '../hooks/useBucketList'
import { formatDate, primaryButton } from './mailboxUi'

export function MailboxBucketList() {
  const list = useBucketList()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [draft, setDraft] = useState('')
  const [removed, setRemoved] = useState<BucketItem | null>(null)

  const years = [...new Set([thisYear, thisYear + 1, ...list.items.map((i) => i.year)])].sort()
  const items = list.items
    .filter((i) => i.year === year)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const todo = items.filter((i) => !i.doneOn)
  const done = items.filter((i) => i.doneOn)

  const submit = () => {
    if (!draft.trim()) return
    list.add(year, draft.split('\n'))
    setDraft('')
  }

  return (
    <section aria-label={`${year} bucket list`} className="mb-10">
      <div role="group" aria-label="Year" className="mb-6 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-[#e8e8ed] p-1">
        {years.map((y) => (
          <button
            key={y}
            type="button"
            aria-pressed={y === year}
            onClick={() => setYear(y)}
            className={`min-h-9 rounded-full px-4 text-[15px] font-medium tabular-nums ${
              y === year ? 'bg-white shadow-sm' : 'text-[#6e6e73]'
            }`}
          >
            {y}
          </button>
        ))}
      </div>

      <div className="mb-3 flex items-baseline justify-between gap-4 px-1">
        <h2 className="text-[22px] font-semibold tracking-[-0.015em]">{year} bucket list</h2>
        {items.length > 0 && (
          <p className="text-[15px] tabular-nums text-[#6e6e73]">
            {done.length} of {items.length} done
          </p>
        )}
      </div>

      {list.error && (
        <p role="status" className="mb-3 px-1 text-[14px] text-[#6e6e73]">
          {list.error}{' '}
          <button type="button" onClick={list.retry} className="py-2 text-[#0066cc]">
            Try again
          </button>
        </p>
      )}

      <div className="overflow-hidden rounded-[22px] bg-white">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="flex items-end gap-3 border-b border-[#e8e8ed] px-5 py-3 sm:px-6"
        >
          <textarea
            value={draft}
            rows={Math.min(8, draft.split('\n').length)}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // isComposing: Enter while a Korean syllable is being typed only finishes it.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
            aria-label={`Add to your ${year} bucket list`}
            placeholder={`Something to do in ${year}`}
            className="min-w-0 flex-1 resize-none bg-transparent py-2.5 text-[17px] leading-snug outline-none placeholder:text-[#86868b]"
          />
          <button type="submit" disabled={!draft.trim()} className={primaryButton}>
            Add
          </button>
        </form>
        <ul className="divide-y divide-[#e8e8ed]">
          {[...todo, ...done].map((item) => (
            <Item
              key={item.id}
              item={item}
              onToggle={() => list.toggle(item.id)}
              onEdit={(body) => list.update(item.id, { body })}
              onRemove={() => {
                setRemoved(item)
                list.remove(item.id)
              }}
            />
          ))}
        </ul>
        {items.length === 0 && !list.loading && (
          <p className="px-5 py-8 text-[15px] leading-relaxed text-[#6e6e73] sm:px-6">
            Nothing here yet. Paste a whole list and each line becomes its own item.
          </p>
        )}
      </div>

      {removed && (
        <p role="status" className="mt-3 px-1 text-[14px] text-[#6e6e73]">
          Deleted “{removed.body.slice(0, 40)}”.{' '}
          <button
            type="button"
            onClick={() => {
              list.restore(removed)
              setRemoved(null)
            }}
            className="py-2 text-[#0066cc]"
          >
            Undo
          </button>
        </p>
      )}

      {todo.length > 0 && year <= thisYear && (
        <button
          type="button"
          onClick={() => {
            for (const i of todo) list.update(i.id, { year: year + 1 })
            setYear(year + 1)
          }}
          className="mt-2 px-1 py-3 text-[15px] text-[#0066cc]"
        >
          Move {todo.length} unfinished to {year + 1}
        </button>
      )}
    </section>
  )
}

function Item({
  item,
  onToggle,
  onEdit,
  onRemove,
}: {
  item: BucketItem
  onToggle: () => void
  onEdit: (body: string) => void
  onRemove: () => void
}) {
  const [text, setText] = useState(item.body)
  const save = () => {
    const next = text.trim()
    if (!next) setText(item.body)
    else if (next !== item.body) onEdit(next)
  }
  return (
    <li className="flex items-start gap-1 py-1.5 pl-2.5 pr-2 sm:pl-3.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={Boolean(item.doneOn)}
        aria-label={item.body}
        onClick={onToggle}
        className="flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
            item.doneOn ? 'border-[#1d1d1f] bg-[#1d1d1f] text-white' : 'border-[#b0b0b5]'
          }`}
        >
          {item.doneOn && <Check size={14} strokeWidth={3} aria-hidden />}
        </span>
      </button>
      <div className="min-w-0 flex-1 py-2.5">
        <div className="grid text-[17px] leading-snug">
          <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words">
            {text || ' '}
          </span>
          <textarea
            value={text}
            rows={1}
            aria-label="Edit item"
            onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
            className={`col-start-1 row-start-1 h-full w-full resize-none overflow-hidden bg-transparent outline-none ${
              item.doneOn ? 'text-[#6e6e73]' : ''
            }`}
          />
        </div>
        {item.doneOn && (
          <p className="mt-0.5 text-[14px] text-[#6e6e73]">Done {formatDate(item.doneOn)}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Delete ${item.body}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center text-[#86868b] hover:text-[#d70015]"
      >
        <X size={17} aria-hidden />
      </button>
    </li>
  )
}
