import { useState } from 'react'
import { BackToLists } from './ListPage'
import { AskFirst } from './Sheet'
import { useWishes } from './useWishes'

export function AsidePage() {
  const { lists, asideLists, asideWishes, update, updateList, remove, removeList } = useWishes()
  const [asking, setAsking] = useState<string | null>(null)
  const nameOf = new Map([...lists, ...asideLists].map((l) => [l.id, l.title]))
  const rows = [
    ...asideLists.map((l) => ({
      id: l.id,
      title: `${l.emoji} ${l.title}`,
      detail: `The whole list, ${l.total} things`,
      restore: () => updateList(l.id, { asideAt: null }),
      remove: () => removeList(l.id),
    })),
    ...asideWishes.map((w) => ({
      id: w.id,
      title: w.title,
      detail: nameOf.get(w.listId) ?? '',
      restore: () => update(w.id, { asideAt: null }),
      remove: () => remove(w.id),
    })),
  ]
  return (
    <div className="mx-auto max-w-[760px]">
      <BackToLists />
      <h1 className="mt-4 text-[32px] font-bold leading-tight tracking-[-0.022em] sm:text-[40px]">
        Set aside
      </h1>
      <p className="mt-1 text-[17px] text-[#6e6e73]">Not gone, just resting until you want them.</p>
      {rows.length === 0 ? (
        <p className="py-16 text-center text-[17px] text-[#6e6e73]">Nothing here.</p>
      ) : (
        <ul className="mt-6 divide-y divide-[#e8e8ed] rounded-[22px] bg-white">
          {rows.map((r) => (
            <li key={r.id} className="px-5 py-4">
              <p className="text-[17px]">{r.title}</p>
              <p className="text-[14px] text-[#6e6e73]">{r.detail}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-7">
                {asking !== r.id && (
                  <button
                    type="button"
                    onClick={r.restore}
                    className="min-h-11 text-[15px] font-medium text-[#0066cc]"
                  >
                    Bring back
                  </button>
                )}
                <AskFirst
                  asking={asking === r.id}
                  onAsk={(a) => setAsking(a ? r.id : null)}
                  label="Delete"
                  question="Delete this for good? You can’t get it back."
                  yes="Delete"
                  onYes={r.remove}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
