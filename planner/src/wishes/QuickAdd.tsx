import { useState } from 'react'
import { Plus } from 'lucide-react'
import { PlanSelect } from './PlanSelect'
import type { Plan } from './plan'
import { BUCKET, useWishes } from './useWishes'

/** One line: type, choose when if it matters, press Enter. */
export function QuickAdd({
  listId,
  placeholder,
  startPlan = null,
  onAdded,
}: {
  listId: string
  placeholder: string
  startPlan?: Plan
  onAdded?: () => void
}) {
  const { add, lists } = useWishes()
  const [category, setCategory] = useState(BUCKET)
  const bucket = listId === BUCKET
  const [title, setTitle] = useState('')
  const [plan, setPlan] = useState<Plan>(startPlan)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return
        add({ listId: bucket ? category : listId, title: title.trim(), plan, bucket })
        setTitle('')
        onAdded?.()
      }}
      className="flex flex-wrap items-center gap-x-2 rounded-[18px] bg-white pl-4 pr-2 focus-within:shadow-[inset_0_0_0_2px_#0071e3]"
    >
      <Plus size={19} className="shrink-0 text-[#6e6e73]" aria-hidden />
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-label={placeholder}
        placeholder={placeholder}
        className="min-w-[55%] flex-1 bg-transparent py-4 pl-1 text-[17px] !outline-none placeholder:text-[#6e6e73]"
      />
      {title.trim() && (
        <span className="ml-auto flex max-w-full items-center">
          {bucket && (
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-11 min-w-0 max-w-[150px] truncate rounded-full bg-transparent text-[14px] text-[#6e6e73]"
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id === BUCKET ? l.title : `${l.emoji} ${l.title}`}
                </option>
              ))}
            </select>
          )}
          <PlanSelect quiet label="When" value={plan} onChange={setPlan} />
          <button type="submit" className="min-h-11 px-3 text-[16px] font-medium text-[#0066cc]">
            Add
          </button>
        </span>
      )}
    </form>
  )
}
