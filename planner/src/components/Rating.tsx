import { Star } from 'lucide-react'

/** Ten stars. Pressing the current score again takes it away. */
export function Rating({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
}) {
  return (
    <div role="group" aria-label={label}>
      <div className="flex items-baseline justify-between text-[14px] text-[#6e6e73]">
        <span>{label}</span>
        <span className="tabular-nums">{value ? `${value}/10` : 'Not rated'}</span>
      </div>
      <div className="-mx-1 mt-1 flex">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} out of 10`}
            aria-pressed={n === value}
            onClick={() => onChange(n === value ? null : n)}
            className="flex h-11 min-w-0 flex-1 items-center justify-center sm:max-w-11"
          >
            <Star
              size={22}
              aria-hidden
              strokeWidth={1.6}
              className={n <= (value ?? 0) ? 'fill-[#1d1d1f] text-[#1d1d1f]' : 'text-[#b0b0b5]'}
            />
          </button>
        ))}
      </div>
    </div>
  )
}
