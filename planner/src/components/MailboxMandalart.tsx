import { useState } from 'react'
import { Check } from 'lucide-react'
import { cellIndex, useMandalart } from '../hooks/useMandalart'
import { todayKey } from '../types/compass'

const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8]
const OUTER = NINE.filter((n) => n !== 4)

export function MailboxMandalart() {
  const plan = useMandalart()
  const now = new Date()
  const thisYear = now.getFullYear()
  // From November on, a new plan is most likely for the year ahead.
  const [year, setYear] = useState(now.getMonth() >= 10 ? thisYear + 1 : thisYear)
  /** Small screens show one 3×3 block at a time. */
  const [open, setOpen] = useState(4)

  const years = [...new Set([thisYear, thisYear + 1, ...plan.years])].sort()
  const actions = OUTER.flatMap((b) => OUTER.map((p) => plan.get(year, cellIndex(b, p)))).filter(
    (c) => c.body.trim(),
  )
  const done = actions.filter((c) => c.doneOn).length
  const goalName = (b: number) => plan.get(year, cellIndex(4, b)).body.trim()
  const goalNumber = (b: number) => OUTER.indexOf(b) + 1

  const block = (b: number) => (
    <div
      key={b}
      role="group"
      aria-label={b === 4 ? 'Main goal and its eight goals' : `Steps for goal ${goalNumber(b)}`}
      className="grid h-full grid-cols-3 gap-px overflow-hidden rounded-[18px] bg-[#d2d2d7]"
    >
      {NINE.map((p) => {
        const cell = cellIndex(b, p)
        const { body, doneOn } = plan.get(year, cell)
        const kind = b === 4 && p === 4 ? 'main' : b === 4 || p === 4 ? 'goal' : 'action'
        const goal = b === 4 ? p : b
        const label =
          kind === 'main'
            ? 'Main goal'
            : kind === 'goal'
              ? `Goal ${goalNumber(goal)}`
              : `Goal ${goalNumber(b)}, step ${goalNumber(p)}`
        return (
          <Cell
            key={p}
            kind={kind}
            label={label}
            body={body}
            done={Boolean(doneOn)}
            onChange={(next) =>
              plan.set(year, cell, next.trim() ? { body: next } : { body: next, doneOn: null })
            }
            onToggle={() => plan.set(year, cell, { doneOn: doneOn ? null : todayKey() })}
          />
        )
      })}
    </div>
  )

  return (
    <section aria-label={`${year} mandalart`} className="mb-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div role="group" aria-label="Year" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-[#e8e8ed] p-1">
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
        <p className="text-[15px] tabular-nums text-[#6e6e73]">
          {actions.length > 0
            ? `${done} of ${actions.length} steps done`
            : 'Start in the middle, then work outwards.'}
        </p>
      </div>

      {plan.error && (
        <p role="status" className="mb-3 px-1 text-[14px] text-[#6e6e73]">
          {plan.error}{' '}
          <button type="button" onClick={plan.retry} className="py-2 text-[#0066cc]">
            Try again
          </button>
        </p>
      )}

      <div className="hidden grid-cols-3 gap-2.5 lg:grid">{NINE.map(block)}</div>

      <div className="lg:hidden">
        <div className="mx-auto max-w-[560px]">{block(open)}</div>
        <div role="group" aria-label="Part of the mandalart" className="mt-4 flex flex-wrap gap-2">
          {[4, ...OUTER].map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={b === open}
              onClick={() => setOpen(b)}
              className={`min-h-10 max-w-full truncate rounded-full px-4 text-[15px] ${
                b === open ? 'bg-[#1d1d1f] text-white' : 'bg-white'
              }`}
            >
              {b === 4 ? 'Centre' : goalName(b) || `Goal ${goalNumber(b)}`}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

const LOOK = {
  main: 'bg-[#1d1d1f] text-white font-semibold',
  goal: 'bg-[#e8e8ed] font-semibold',
  action: 'bg-white',
}

function Cell({
  kind,
  label,
  body,
  done,
  onChange,
  onToggle,
}: {
  kind: 'main' | 'goal' | 'action'
  label: string
  body: string
  done: boolean
  onChange: (body: string) => void
  onToggle: () => void
}) {
  const hint = kind === 'action' ? '' : label
  return (
    <div
      className={`relative flex min-h-[116px] focus-within:z-10 focus-within:shadow-[inset_0_0_0_2px_#0071e3] lg:min-h-[104px] ${LOOK[kind]}`}
    >
      <label className="flex min-w-0 flex-1 cursor-text items-center px-2 py-7">
        <span
          className={`grid w-full text-center leading-[1.35] ${
            body.length > 22 ? 'text-[13px]' : 'text-[15px] lg:text-[14px]'
          }`}
        >
          <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
            {body || hint || ' '}
          </span>
          <textarea
            value={body}
            rows={1}
            aria-label={label}
            placeholder={hint}
            onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
            className={`col-start-1 row-start-1 h-full w-full resize-none overflow-hidden bg-transparent text-center outline-none [overflow-wrap:anywhere] ${
              kind === 'main' ? 'placeholder:text-[#a1a1a6]' : 'placeholder:text-[#6e6e73]'
            } placeholder:font-normal ${done ? 'text-[#6e6e73] line-through' : ''}`}
          />
        </span>
      </label>
      {kind === 'action' && body.trim() && (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`Done: ${body}`}
          onClick={onToggle}
          className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center"
        >
          <span
            className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border-[1.5px] ${
              done ? 'border-[#1d1d1f] bg-[#1d1d1f] text-white' : 'border-[#b0b0b5]'
            }`}
          >
            {done && <Check size={11} strokeWidth={3.5} aria-hidden />}
          </span>
        </button>
      )}
    </div>
  )
}
