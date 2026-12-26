import { useState } from 'react'
import { ChevronDown, ChevronRight, Search, Star } from 'lucide-react'
import { KINDS, OUTSIDE, ZONES, type PeopleActions, type Person } from '../hooks/usePeople'
import { MBTI } from '../data/peopleOptions'
import { todayKey } from '../types/compass'
import { matches } from './PeoplePicker'
import { PersonFace } from './PersonFace'
import { splitList } from './PickMany'

const FILTERS = [
  { id: 'mbti', label: 'MBTI' },
  { id: 'kind', label: 'Tie' },
  { id: 'zone', label: 'Distance' },
  { id: 'rating', label: 'Compatibility' },
  { id: 'place', label: 'Country' },
  { id: 'field', label: 'Field' },
  { id: 'howMet', label: 'How you met' },
] as const
type FilterId = (typeof FILTERS)[number]['id']
const EMPTY: Record<FilterId, string> = {
  mbti: '', kind: '', zone: '', rating: '', place: '', field: '', howMet: '',
}

const SORTS = [
  { id: 'zone', label: 'By distance' },
  { id: 'rating', label: 'By compatibility' },
  { id: 'mbti', label: 'By MBTI' },
  { id: 'name', label: 'By name' },
  { id: 'met', label: 'Newest first' },
] as const
type SortId = (typeof SORTS)[number]['id']

type Row = { p: Person; zone: number }

/** The filter values one person answers to, in lower case. */
function valuesOf({ p, zone }: Row, id: FilterId): string[] {
  if (id === 'zone') return [String(zone)]
  if (id === 'rating')
    return p.rating ? ['9', '7', '5', '1'].filter((min) => p.rating! >= Number(min)) : ['none']
  if (id === 'place' || id === 'field') return splitList(p[id]).map((v) => v.toLowerCase())
  if (id === 'mbti') return [p.mbti || 'none']
  return p[id] ? [p[id].toLowerCase()] : []
}

export function PeopleList({
  actions,
  onOpen,
}: {
  actions: PeopleActions
  onOpen: (id: string) => void
}) {
  const { people, photos, zoneOn } = actions
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState(EMPTY)
  const [sort, setSort] = useState<SortId>('zone')
  const today = todayKey()
  const rows: Row[] = people.map((p) => ({ p, zone: zoneOn(p.id, today) ?? OUTSIDE }))

  const passes = (row: Row, except?: FilterId) =>
    matches(row.p, query) &&
    FILTERS.every(
      ({ id }) => id === except || !filters[id] || valuesOf(row, id).includes(filters[id]),
    )

  /** Only answers somebody has, counted against the other filters. */
  const optionsOf = (id: FilterId): { value: string; label: string; n: number }[] => {
    const count = new Map<string, number>()
    for (const row of rows)
      if (passes(row, id))
        for (const v of new Set(valuesOf(row, id))) count.set(v, (count.get(v) ?? 0) + 1)
    if (filters[id] && !count.has(filters[id])) count.set(filters[id], 0)
    const fixed: Partial<Record<FilterId, [string, string][]>> = {
      mbti: [...MBTI.map((m): [string, string] => [m, m]), ['none', 'Not sure']],
      kind: KINDS.map((k) => [k.id, k.label]),
      zone: ZONES.map((z, i) => [String(i), z]),
      rating: [['9', '9 or more'], ['7', '7 or more'], ['5', '5 or more'], ['1', 'Any score'], ['none', 'Not rated']],
    }
    const list = fixed[id]
    if (list)
      return list.flatMap(([value, label]) =>
        count.has(value) ? [{ value, label, n: count.get(value)! }] : [],
      )
    const names = new Map<string, string>()
    for (const { p } of rows)
      for (const v of id === 'howMet' ? [p.howMet] : splitList(p[id as 'place' | 'field']))
        if (v && !names.has(v.toLowerCase())) names.set(v.toLowerCase(), v)
    return [...count]
      .map(([value, n]) => ({ value, label: names.get(value) ?? value, n }))
      .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'ko'))
  }

  const byName = (a: Row, b: Row) => a.p.name.localeCompare(b.p.name, 'ko')
  const compare: Record<SortId, (a: Row, b: Row) => number> = {
    zone: (a, b) => a.zone - b.zone,
    rating: (a, b) => (b.p.rating ?? 0) - (a.p.rating ?? 0),
    mbti: (a, b) => (a.p.mbti || 'Z').localeCompare(b.p.mbti || 'Z'),
    name: () => 0,
    met: (a, b) => b.p.metOn.localeCompare(a.p.metOn),
  }
  const found = rows.filter((r) => passes(r)).sort((a, b) => compare[sort](a, b) || byName(a, b))

  const headingOf = ({ p, zone }: Row): string =>
    sort === 'zone'
      ? ZONES[zone]
      : sort === 'mbti'
        ? p.mbti || 'Not sure'
        : sort === 'rating'
          ? p.rating
            ? `${p.rating}/10`
            : 'Not rated'
          : sort === 'met'
            ? p.metOn.slice(0, 4) || 'No date'
            : ''
  const groups: { heading: string; rows: Row[] }[] = []
  for (const row of found) {
    const heading = headingOf(row)
    if (groups.at(-1)?.heading === heading) groups.at(-1)!.rows.push(row)
    else groups.push({ heading, rows: [row] })
  }
  const filtering = Object.values(filters).some(Boolean)

  return (
    <>
      <label className="flex items-center gap-3 rounded-[16px] bg-white px-4 focus-within:shadow-[inset_0_0_0_2px_#0071e3]">
        <Search size={18} className="shrink-0 text-[#6e6e73]" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search people"
          placeholder="Name, field, country, MBTI…"
          className="min-w-0 flex-1 bg-transparent py-3.5 text-[17px] !outline-none placeholder:text-[#6e6e73]"
        />
      </label>

      <div role="group" aria-label="Filters" className="mt-3 flex flex-wrap gap-2">
        {FILTERS.map(({ id, label }) => {
          const on = Boolean(filters[id])
          const options = optionsOf(id)
          const chosen = options.find((o) => o.value === filters[id])?.label
          return (
            <span
              key={id}
              className={`relative flex min-h-10 max-w-full items-center gap-1.5 rounded-full pl-4 pr-3 text-[15px] focus-within:shadow-[0_0_0_2px_#0071e3] ${
                on ? 'bg-[#1d1d1f] text-white' : 'bg-white'
              }`}
            >
              <span aria-hidden className="truncate">
                {on ? (id === 'rating' ? `Compatibility ${chosen?.toLowerCase()}` : chosen) : label}
              </span>
              <ChevronDown size={15} className={`shrink-0 ${on ? '' : 'text-[#6e6e73]'}`} aria-hidden />
              <select
                aria-label={label}
                value={filters[id]}
                onChange={(e) => setFilters((f) => ({ ...f, [id]: e.target.value }))}
                className="absolute inset-0 h-full w-full cursor-pointer text-[16px] text-[#1d1d1f] opacity-0"
              >
                <option value="">All</option>
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label} ({o.n})
                  </option>
                ))}
              </select>
            </span>
          )
        })}
        {filtering && (
          <button
            type="button"
            onClick={() => setFilters(EMPTY)}
            className="min-h-10 px-2 text-[15px] text-[#0066cc]"
          >
            Clear
          </button>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between text-[15px] text-[#6e6e73]">
        <span role="status">
          {found.length} {found.length === 1 ? 'person' : 'people'}
        </span>
        <span className="relative flex min-h-10 items-center gap-1.5 rounded-full focus-within:shadow-[0_0_0_2px_#0071e3]">
          <span aria-hidden>{SORTS.find((s) => s.id === sort)!.label}</span>
          <ChevronDown size={15} aria-hidden />
          <select
            aria-label="Order"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortId)}
            className="absolute inset-0 h-full w-full cursor-pointer text-[16px] text-[#1d1d1f] opacity-0"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </span>
      </div>

      {found.length === 0 ? (
        <p className="py-14 text-center text-[17px] text-[#6e6e73]">
          {people.length === 0 ? 'Nobody here yet. Add the first person.' : 'Nobody matches.'}
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.heading} aria-label={g.heading || 'Everyone'} className="mb-6 mt-2">
            {g.heading && (
              <h2 className="mb-2 text-[17px] font-semibold tabular-nums">
                {g.heading} <span className="font-normal text-[#6e6e73]">{g.rows.length}</span>
              </h2>
            )}
            <ul className="divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white">
              {g.rows.map(({ p, zone }) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(p.id)}
                    className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-[#fafafc]"
                  >
                    <PersonFace person={p} photo={photos[p.id]} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[17px]">{p.name}</span>
                      <span className="block truncate text-[14px] text-[#6e6e73]">
                        {[p.mbti, p.canHelp || [p.field, p.place].filter(Boolean).join(', ') || p.howMet]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                    {p.rating && sort !== 'rating' && (
                      <span
                        aria-label={`Compatibility ${p.rating} out of 10`}
                        className="flex shrink-0 items-center gap-1 text-[14px] tabular-nums"
                      >
                        <Star size={13} className="fill-current" aria-hidden />
                        {p.rating}
                      </span>
                    )}
                    {sort !== 'zone' && (
                      <span className="shrink-0 text-[14px] text-[#6e6e73]">{ZONES[zone]}</span>
                    )}
                    <ChevronRight size={17} className="shrink-0 text-[#b0b0b5]" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  )
}
