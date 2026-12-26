import { useMemo, useState } from 'react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import {
  KINDS,
  OUTSIDE,
  ZONES,
  kindOf,
  usePeople,
  type PersonKind,
} from '../hooks/usePeople'
import { todayKey } from '../types/compass'
import { MakePrivate } from './AuthForms'
import { PeoplePicker, matches } from './PeoplePicker'
import { PeopleRoom } from './PeopleRoom'
import { PeopleStats } from './PeopleStats'
import { PersonFace, shortName } from './PersonFace'
import { Choices, PersonSheet, zoneOptions } from './PersonSheet'

export function PeopleView() {
  const { user } = useAuth()
  const isPrivate = user.user_metadata?.planner_private === true
  return (
    <div className="mailbox-page min-h-screen px-5 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pt-6 sm:px-8 sm:pt-12">
      {isPrivate ? <People /> : <MakePrivate />}
    </div>
  )
}

/** Last day of each month from the first move until now; the current month ends today. */
function monthEnds(first: string, today: string): string[] {
  const out: string[] = []
  let y = Number(first.slice(0, 4))
  let m = Number(first.slice(5, 7))
  while (`${y}-${String(m).padStart(2, '0')}` < today.slice(0, 7)) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
    out.push(`${y}-${String(m).padStart(2, '0')}-${last}`)
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return [...out, today]
}

const monthLabel = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

function People() {
  const actions = usePeople()
  const { people, history, zoneOn } = actions
  const [tab, setTab] = useState<'room' | 'everyone' | 'stats'>('room')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sheet, setSheet] = useState<string | 'new' | null>(null)
  /** Part of the room being filled from the picker. */
  const [adding, setAdding] = useState<number | null>(null)
  const [start, setStart] = useState<{ name: string; zone: number } | null>(null)
  const [outsideQuery, setOutsideQuery] = useState('')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<PersonKind | 'all'>('all')
  /** Months back from now; 0 is today. */
  const [back, setBack] = useState(0)
  const [showOutside, setShowOutside] = useState(false)

  const today = todayKey()
  const months = useMemo(() => {
    // Everyone starts outside, so the story begins the first time somebody comes in.
    const inside = [...history.values()].flat().filter((m) => m.zone < OUTSIDE)
    const first = inside.reduce((a, m) => (m.movedOn < a ? m.movedOn : a), today)
    return monthEnds(first, today)
  }, [history, today])
  const steps = Math.min(back, months.length - 1)
  const day = months[months.length - 1 - steps]
  const past = steps > 0

  const placed = people.flatMap((person) => {
    const zone = zoneOn(person.id, day)
    return zone === null ? [] : [{ person, zone }]
  })
  const byName = (a: { person: { name: string } }, b: { person: { name: string } }) =>
    a.person.name.localeCompare(b.person.name, 'ko')
  const outside = placed.filter((p) => p.zone === OUTSIDE).sort(byName)
  const outsideFound = outside.filter((p) => matches(p.person, outsideQuery))
  const inside = placed.length - outside.length

  const found = people
    .map((person) => ({ person, zone: zoneOn(person.id, today) ?? OUTSIDE }))
    .filter(({ person: p }) => {
      if (kind !== 'all' && p.kind !== kind) return false
      return matches(p, query)
    })
    .sort((a, b) => a.zone - b.zone || byName(a, b))

  const selected = people.find((p) => p.id === selectedId)
  const open = sheet === 'new' ? undefined : people.find((p) => p.id === sheet)

  return (
    <div className="mailbox-enter mx-auto max-w-[760px]">
      <header className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-[34px] font-bold leading-tight tracking-[-0.022em] sm:text-[40px]">
          People
        </h1>
        <button
          type="button"
          aria-label="Add someone"
          onClick={() => {
            setStart(null)
            setSheet('new')
          }}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white transition active:scale-95"
        >
          <Plus size={21} aria-hidden />
        </button>
      </header>

      <nav aria-label="People sections" className="mb-6 flex gap-7 border-b border-[#d2d2d7]">
        {(['room', 'everyone', 'stats'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-current={tab === t ? 'page' : undefined}
            onClick={() => setTab(t)}
            className={`-mb-px min-h-11 border-b-2 text-[17px] font-medium ${
              tab === t ? 'border-[#1d1d1f]' : 'border-transparent text-[#6e6e73]'
            }`}
          >
            {{ room: 'My room', everyone: 'Everyone', stats: 'Stats' }[t]}
          </button>
        ))}
      </nav>

      {actions.error && (
        <p role="status" className="mb-4 text-[14px] text-[#6e6e73]">
          {actions.error}{' '}
          <button type="button" onClick={() => void actions.retry()} className="py-2 text-[#0066cc]">
            Try again
          </button>
        </p>
      )}

      {actions.loadFailed ? (
        <p role="alert" className="py-16 text-center text-[17px] text-[#6e6e73]">
          Could not load your people.{' '}
          <button type="button" onClick={() => void actions.reload()} className="py-2 text-[#0066cc]">
            Try again
          </button>
        </p>
      ) : actions.loading && people.length === 0 ? (
        <p className="py-16 text-center text-[17px] text-[#6e6e73]">Loading…</p>
      ) : tab === 'room' ? (
        <>
          <div className="pt-3">
          <PeopleRoom
            placed={placed}
            photos={actions.photos}
            selectedId={selectedId}
            locked={past}
            onSelect={setSelectedId}
            onAddTo={setAdding}
            onDrop={(id, zone, angle) => {
              actions.update(id, { angle })
              if (zone !== zoneOn(id, today)) actions.move(id, zone)
            }}
          />
          </div>

          <div className="mx-auto mt-4 max-w-[620px]">
            {selected ? (
              <div className="rounded-[22px] bg-white px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <PersonFace person={selected} photo={actions.photos[selected.id]} size={52} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[19px] font-semibold">{selected.name}</p>
                    <p className="truncate text-[14px] text-[#6e6e73]">
                      {[kindOf(selected.kind).label, selected.mbti, selected.howMet, selected.field]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheet(selected.id)}
                    className="min-h-11 shrink-0 text-[16px] text-[#0066cc]"
                  >
                    Details
                  </button>
                </div>
                {!past && (
                  <div className="mt-3">
                    <Choices
                      label={`Distance of ${selected.name}`}
                      options={zoneOptions}
                      value={zoneOn(selected.id, today)}
                      onChange={(zone) => actions.move(selected.id, zone)}
                    />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-center text-[15px] text-[#6e6e73]">
                {past
                  ? `Your room in ${monthLabel(day)}`
                  : inside === 0
                    ? 'Your room is empty. Tap a circle to bring people in.'
                    : 'Tap a circle to add people, or drag them closer or further away.'}
              </p>
            )}

            {months.length > 1 && (
              <div className="mt-6">
                <div className="flex items-baseline justify-between">
                  <label htmlFor="room-time" className="text-[17px] font-semibold tabular-nums">
                    {past ? monthLabel(day) : 'Today'}
                  </label>
                  {past && (
                    <button
                      type="button"
                      onClick={() => setBack(0)}
                      className="min-h-10 text-[15px] text-[#0066cc]"
                    >
                      Back to today
                    </button>
                  )}
                </div>
                <input
                  id="room-time"
                  type="range"
                  min={0}
                  max={months.length - 1}
                  value={months.length - 1 - steps}
                  aria-valuetext={past ? monthLabel(day) : 'Today'}
                  onChange={(e) => setBack(months.length - 1 - Number(e.target.value))}
                  className="mt-2 h-8 w-full accent-[#1d1d1f]"
                />
              </div>
            )}

            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-[#6e6e73]">
              {KINDS.map((k) => (
                <li key={k.id} className="flex items-center gap-2">
                  <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: k.color }} />
                  {k.label}
                </li>
              ))}
            </ul>

            {outside.length > 0 && (
              <section className="mt-8">
                <h2 className="text-[20px] font-semibold tracking-[-0.015em]">
                  Outside <span className="font-normal text-[#6e6e73]">{outside.length}</span>
                </h2>
                {outside.length > 8 && (
                  <label className="mt-3 flex items-center gap-3 rounded-[14px] bg-white px-4 focus-within:shadow-[inset_0_0_0_2px_#0071e3]">
                    <Search size={17} className="shrink-0 text-[#6e6e73]" aria-hidden />
                    <input
                      type="search"
                      value={outsideQuery}
                      onChange={(e) => setOutsideQuery(e.target.value)}
                      aria-label="Search outside"
                      placeholder="Search outside"
                      className="min-w-0 flex-1 bg-transparent py-3 text-[17px] !outline-none placeholder:text-[#6e6e73]"
                    />
                  </label>
                )}
                {outsideQuery.trim() && outsideFound.length === 0 && (
                  <p className="mt-3 text-[15px] text-[#6e6e73]">Nobody outside matches.</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {(showOutside || outsideQuery.trim()
                    ? outsideFound
                    : outsideFound.slice(0, 18)
                  ).map(({ person }) => (
                    <button
                      key={person.id}
                      type="button"
                      aria-pressed={person.id === selectedId}
                      onClick={() => {
                        setSelectedId(person.id)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                      className={`flex min-h-10 max-w-full items-center gap-2 rounded-full px-3.5 text-[15px] ${
                        person.id === selectedId ? 'bg-[#1d1d1f] text-white' : 'bg-white'
                      }`}
                    >
                      <span
                        aria-hidden
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: kindOf(person.kind).color }}
                      />
                      <span className="truncate">{shortName(person.name)}</span>
                    </button>
                  ))}
                  {outside.length > 18 && !outsideQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setShowOutside((v) => !v)}
                      className="min-h-10 px-3 text-[15px] text-[#0066cc]"
                    >
                      {showOutside ? 'Show fewer' : `Show all ${outside.length}`}
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>
        </>
      ) : tab === 'stats' ? (
        <PeopleStats actions={actions} onOpen={setSheet} />
      ) : (
        <>
          <label className="flex items-center gap-3 rounded-[16px] bg-white px-4 focus-within:shadow-[inset_0_0_0_2px_#0071e3]">
            <Search size={18} className="shrink-0 text-[#6e6e73]" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search people"
              placeholder="Name, field, country, MBTI…"
              className="min-w-0 flex-1 bg-transparent py-3.5 text-[17px] !outline-none placeholder:text-[#86868b]"
            />
          </label>
          <div className="my-4">
            <Choices<PersonKind | 'all'>
              label="Kind of tie"
              options={[{ id: 'all', label: 'All' }, ...KINDS]}
              value={kind}
              onChange={setKind}
            />
          </div>
          {found.length === 0 ? (
            <p className="py-14 text-center text-[17px] text-[#6e6e73]">
              {people.length === 0 ? 'Nobody here yet. Add the first person.' : 'Nobody matches.'}
            </p>
          ) : (
            <ul className="divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white">
              {found.map(({ person: p, zone }) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSheet(p.id)}
                    className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-[#fafafc]"
                  >
                    <PersonFace person={p} photo={actions.photos[p.id]} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[17px]">{p.name}</span>
                      <span className="block truncate text-[14px] text-[#6e6e73]">
                        {p.canHelp || [p.field, p.place].filter(Boolean).join(', ') || p.howMet}
                      </span>
                    </span>
                    <span className="shrink-0 text-[14px] text-[#6e6e73]">{ZONES[zone]}</span>
                    <ChevronRight size={17} className="shrink-0 text-[#b0b0b5]" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {adding !== null && (
        <PeoplePicker
          key={adding}
          zone={adding}
          people={people.map((person) => ({ person, zone: zoneOn(person.id, today) ?? OUTSIDE }))}
          photos={actions.photos}
          onClose={() => setAdding(null)}
          onPick={(ids) => {
            for (const id of ids) actions.move(id, adding)
            setAdding(null)
          }}
          onAddNew={(name) => {
            setStart({ name, zone: adding })
            setAdding(null)
            setSheet('new')
          }}
        />
      )}

      {sheet && (sheet === 'new' || open) && (
        <PersonSheet
          key={sheet}
          person={open}
          startName={start?.name}
          startZone={start?.zone}
          history={open ? (history.get(open.id) ?? []) : []}
          actions={actions}
          onOpenOther={setSheet}
          onClose={(added) => {
            setSheet(null)
            if (added) setSelectedId(added)
          }}
        />
      )}
    </div>
  )
}
