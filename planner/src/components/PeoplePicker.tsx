import { useState } from 'react'
import { Check, Plus, Search, X } from 'lucide-react'
import { ZONES, type Person } from '../hooks/usePeople'
import { PersonFace } from './PersonFace'
import { Sheet, primaryButton } from './mailboxUi'

export function matches(p: Person, query: string): boolean {
  const all = [p.name, p.canHelp, p.field, p.place, p.howMet, p.contact, p.note, p.mbti]
    .join(' ')
    .toLowerCase()
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((w) => all.includes(w))
}

/** Search and tick several people, then bring them all into one part of the room. */
export function PeoplePicker({
  zone,
  people,
  photos,
  onClose,
  onPick,
  onAddNew,
}: {
  zone: number
  people: { person: Person; zone: number }[]
  photos: Record<string, string>
  onClose: () => void
  onPick: (ids: string[]) => void
  onAddNew: (name: string) => void
}) {
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const found = people
    .filter((p) => p.zone !== zone && matches(p.person, query))
    // Whoever is already nearer than outside goes last: they have been placed once.
    .sort((a, b) => b.zone - a.zone || a.person.name.localeCompare(b.person.name, 'ko'))

  return (
    <Sheet label={`Add to ${ZONES[zone]}`} onClose={onClose}>
      <div className="flex h-[82dvh] max-h-[720px] flex-col">
        <header className="flex items-center justify-between px-6 pb-3 pt-5">
          <h2 className="text-[22px] font-semibold tracking-[-0.015em]">Add to {ZONES[zone]}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-[#6e6e73]"
          >
            <X size={20} aria-hidden />
          </button>
        </header>
        <label className="mx-6 flex items-center gap-3 rounded-[14px] bg-[#f0f0f3] px-4 focus-within:shadow-[inset_0_0_0_2px_#0071e3]">
          <Search size={18} className="shrink-0 text-[#6e6e73]" aria-hidden />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search people"
            placeholder="Name, field, country, MBTI…"
            className="min-w-0 flex-1 bg-transparent py-3 text-[17px] !outline-none placeholder:text-[#6e6e73]"
          />
        </label>

        <ul className="mt-2 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {found.map(({ person, zone: now }) => {
            const on = picked.includes(person.id)
            return (
              <li key={person.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={person.name}
                  onClick={() =>
                    setPicked((ids) =>
                      on ? ids.filter((id) => id !== person.id) : [...ids, person.id],
                    )
                  }
                  className={`flex w-full items-center gap-3.5 rounded-[14px] px-3 py-2 text-left ${
                    on ? 'bg-[#f0f0f3]' : 'hover:bg-[#fafafc]'
                  }`}
                >
                  <PersonFace person={person} photo={photos[person.id]} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px]">{person.name}</span>
                    <span className="block truncate text-[14px] text-[#6e6e73]">
                      {[now === 3 ? '' : ZONES[now], person.howMet, person.field]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </span>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                      on ? 'border-[#1d1d1f] bg-[#1d1d1f] text-white' : 'border-[#b0b0b5]'
                    }`}
                  >
                    {on && <Check size={14} strokeWidth={3} aria-hidden />}
                  </span>
                </button>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              onClick={() => onAddNew(query.trim())}
              className="flex w-full items-center gap-3.5 rounded-[14px] px-3 py-2 text-left text-[17px] text-[#0066cc]"
            >
              <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#f0f0f3]">
                <Plus size={19} aria-hidden />
              </span>
              <span className="truncate">
                {query.trim() ? `Add “${query.trim()}” as someone new` : 'Add someone new'}
              </span>
            </button>
          </li>
        </ul>

        <footer className="border-t border-[#e8e8ed] px-6 py-4">
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={() => onPick(picked)}
            className={`w-full ${primaryButton}`}
          >
            {picked.length === 0
              ? 'Choose people'
              : `Add ${picked.length} to ${ZONES[zone]}`}
          </button>
        </footer>
      </div>
    </Sheet>
  )
}
