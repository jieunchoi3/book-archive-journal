import { ChevronLeft, ChevronRight } from 'lucide-react'
import { monthName } from './MonthPicker'

/** One year at a time; a dot marks the months in which somebody moved. */
export function MonthStrip({
  value,
  now,
  changed,
  onChange,
}: {
  value: string
  now: string
  changed: Set<string>
  onChange: (month: string) => void
}) {
  const year = Number(value.slice(0, 4))
  const toYear = (y: number) => {
    const next = `${y}${value.slice(4)}`
    onChange(next > now ? now : next)
  }
  const arrow =
    'flex h-11 w-11 items-center justify-center rounded-full text-[#6e6e73] disabled:text-[#d2d2d7]'
  return (
    <div role="group" aria-label="Month">
      <div className="flex items-center justify-between">
        <h2 aria-live="polite" className="text-[20px] font-semibold tracking-[-0.015em]">
          {monthName(value)}
        </h2>
        <div className="-mr-2 flex items-center">
          {value !== now && (
            <button
              type="button"
              onClick={() => onChange(now)}
              className="min-h-11 px-2 text-[15px] text-[#0066cc]"
            >
              This month
            </button>
          )}
          <button
            type="button"
            aria-label={`Go to ${year - 1}`}
            disabled={year <= 2000}
            onClick={() => toYear(year - 1)}
            className={arrow}
          >
            <ChevronLeft size={19} aria-hidden />
          </button>
          <span className="text-[15px] tabular-nums text-[#6e6e73]">{year}</span>
          <button
            type="button"
            aria-label={`Go to ${year + 1}`}
            disabled={year >= Number(now.slice(0, 4))}
            onClick={() => toYear(year + 1)}
            className={arrow}
          >
            <ChevronRight size={19} aria-hidden />
          </button>
        </div>
      </div>
      <div className="mt-1 grid grid-cols-12 rounded-[14px] bg-white p-1">
        {Array.from({ length: 12 }, (_, i) => {
          const key = `${year}-${String(i + 1).padStart(2, '0')}`
          const on = key === value
          return (
            <button
              key={key}
              type="button"
              disabled={key > now}
              aria-pressed={on}
              aria-label={`${monthName(key)}${changed.has(key) ? ', changed' : ''}`}
              onClick={() => onChange(key)}
              className={`flex h-11 flex-col items-center justify-center rounded-[10px] text-[12px] disabled:text-[#c7c7cc] sm:text-[14px] ${
                on ? 'bg-[#1d1d1f] text-white' : 'text-[#1d1d1f]'
              }`}
            >
              {monthName(key, 'short').slice(0, 3)}
              <span
                aria-hidden
                className={`mt-0.5 h-1 w-1 rounded-full ${changed.has(key) ? 'bg-current' : ''}`}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
