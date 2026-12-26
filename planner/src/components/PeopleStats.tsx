import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { KINDS, type PeopleActions, type Person } from '../hooks/usePeople'
import { todayKey } from '../types/compass'
import { PersonFace } from './PersonFace'

const DAY = 86_400_000
const plural = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

export function PeopleStats({
  actions,
  onOpen,
}: {
  actions: PeopleActions
  onOpen: (id: string) => void
}) {
  const { people, history, photos } = actions
  const today = todayKey()
  const thisYear = Number(today.slice(0, 4))
  const [picked, setPicked] = useState<number | null>(null)
  const [showUndated, setShowUndated] = useState(false)

  const dated = people.filter((p) => p.metOn)
  const undated = people
    .filter((p) => !p.metOn)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  const first = dated.reduce((y, p) => Math.min(y, Number(p.metOn.slice(0, 4))), thisYear)
  const years = Array.from({ length: thisYear - first + 1 }, (_, i) => first + i)
  const metIn = (y: number) => dated.filter((p) => p.metOn.startsWith(`${y}-`))
  const most = Math.max(1, ...years.map((y) => metIn(y).length))
  const year = picked ?? thisYear
  const met = metIn(year).sort((a, b) => a.metOn.localeCompare(b.metOn))
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`
    return { key, people: met.filter((p) => p.metOn === key) }
  })
  const ways = new Map<string, number>()
  for (const p of met) if (p.howMet) ways.set(p.howMet, (ways.get(p.howMet) ?? 0) + 1)
  const topWays = [...ways].sort((a, b) => b[1] - a[1]).slice(0, 5)

  /** Days in Close or In the room during the chosen year. */
  const from = Date.parse(`${year}-01-01`)
  const until = Math.min(Date.parse(`${year + 1}-01-01`), Date.parse(today) + DAY)
  const near = people
    .map((person) => {
      const moves = history.get(person.id) ?? []
      let days = 0
      let close = 0
      moves.forEach((m, i) => {
        const start = Math.max(from, Date.parse(m.movedOn))
        const end = Math.min(until, moves[i + 1] ? Date.parse(moves[i + 1].movedOn) : until)
        if (end <= start || m.zone > 1) return
        const d = Math.round((end - start) / DAY)
        days += d
        if (m.zone === 0) close += d
      })
      return { person, days, close }
    })
    .filter((n) => n.days > 0)
    .sort((a, b) => b.close - a.close || b.days - a.days)
    .slice(0, 8)

  const Row = ({ person, detail }: { person: Person; detail: string }) => (
    <li>
      <button
        type="button"
        onClick={() => onOpen(person.id)}
        className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-[#fafafc]"
      >
        <PersonFace person={person} photo={photos[person.id]} size={40} />
        <span className="min-w-0 flex-1 truncate text-[17px]">{person.name}</span>
        <span className="shrink-0 text-[14px] tabular-nums text-[#6e6e73]">{detail}</span>
        <ChevronRight size={17} className="shrink-0 text-[#b0b0b5]" aria-hidden />
      </button>
    </li>
  )

  return (
    <div className="space-y-10">
      {undated.length > 0 && (
        <section className="rounded-[22px] bg-white">
          <button
            type="button"
            aria-expanded={showUndated}
            onClick={() => setShowUndated((v) => !v)}
            className="flex min-h-[60px] w-full items-center justify-between gap-4 px-5 text-left text-[17px]"
          >
            <span>{plural(undated.length)} without a year</span>
            <span className="shrink-0 text-[15px] text-[#0066cc]">
              {showUndated ? 'Hide' : 'Add when you met'}
            </span>
          </button>
          {showUndated && (
            <ul className="divide-y divide-[#e8e8ed] border-t border-[#e8e8ed]">
              {undated.map((p) => (
                <Row key={p.id} person={p} detail={p.howMet} />
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-label="New people each year">
        <h2 className="text-[22px] font-semibold tracking-[-0.015em]">New people each year</h2>
        <ul className="mt-5 flex items-end gap-2 overflow-x-auto pb-1 sm:gap-4">
          {years.map((y) => {
            const group = metIn(y)
            return (
              <li key={y} className="min-w-[52px] max-w-[104px] flex-1">
                <button
                  type="button"
                  aria-pressed={y === year}
                  aria-label={`${y}: ${plural(group.length)}`}
                  onClick={() => setPicked(y)}
                  className="group flex w-full flex-col items-center"
                >
                  <span className="mb-1.5 text-[15px] font-medium tabular-nums">{group.length}</span>
                  <span
                    className="flex w-full flex-col-reverse gap-[2px] overflow-hidden rounded-[10px]"
                    style={{ height: 170 * (group.length / most) || 3 }}
                  >
                    {group.length === 0 ? (
                      <span className="h-full bg-[#d2d2d7]" />
                    ) : (
                      KINDS.map((k) => {
                        const n = group.filter((p) => p.kind === k.id).length
                        return n ? (
                          <span
                            key={k.id}
                            className={`transition-opacity ${y === year ? '' : 'opacity-40 group-hover:opacity-70'}`}
                            style={{ flexGrow: n, backgroundColor: k.color }}
                          />
                        ) : null
                      })
                    )}
                  </span>
                  <span
                    className={`mt-2 text-[15px] tabular-nums ${y === year ? 'font-semibold' : 'text-[#6e6e73]'}`}
                  >
                    {y}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-[#6e6e73]">
          {KINDS.map((k) => (
            <li key={k.id} className="flex items-center gap-2">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: k.color }} />
              {k.label} {met.filter((p) => p.kind === k.id).length}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label={`People met in ${year}`}>
        <h2 className="text-[22px] font-semibold tracking-[-0.015em]">Met in {year}</h2>
        {met.length === 0 ? (
          <p className="mt-3 text-[17px] text-[#6e6e73]">Nobody with a date in {year} yet.</p>
        ) : (
          <>
            {topWays.length > 0 && (
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#6e6e73]">
                {topWays.map(([way, n]) => `${way} ${n}`).join(', ')}
              </p>
            )}
            <ol className="mt-4 divide-y divide-[#e8e8ed] rounded-[22px] bg-white">
              {months
                .filter((m) => m.people.length)
                .map((m) => (
                  <li key={m.key} className="flex gap-4 px-5 py-4">
                    <span className="w-10 shrink-0 pt-2.5 text-[15px] text-[#6e6e73]">
                      {new Date(`${m.key}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'short' })}
                    </span>
                    <ul className="flex flex-wrap gap-x-3 gap-y-3">
                      {m.people.map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => onOpen(p.id)}
                            className="flex w-[64px] flex-col items-center"
                          >
                            <PersonFace person={p} photo={photos[p.id]} size={44} />
                            <span className="mt-1 w-full truncate text-center text-[12px]">{p.name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
            </ol>
          </>
        )}
      </section>

      <section aria-label={`Closest in ${year}`}>
        <h2 className="text-[22px] font-semibold tracking-[-0.015em]">Closest in {year}</h2>
        {near.length === 0 ? (
          <p className="mt-3 text-[17px] leading-relaxed text-[#6e6e73]">
            Nobody was in your room in {year}. Bring people in, or add an earlier time in their
            details.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white">
            {near.map(({ person, days, close }) => (
              <Row
                key={person.id}
                person={person}
                detail={close ? `Close, ${span(close)}` : `In room, ${span(days)}`}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function span(days: number): string {
  if (days < 45) return `${days} ${days === 1 ? 'day' : 'days'}`
  const months = Math.round(days / 30.4)
  return `${months} months`
}
