import { Star } from 'lucide-react'

export function Stars({
  value,
  onChange,
}: {
  value: number | null
  onChange: (value: number | null) => void
}) {
  return (
    <div role="group" aria-label="Rating" className="-ml-2 flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`${n} out of 5`}
          aria-pressed={n === value}
          onClick={() => onChange(n === value ? null : n)}
          className="flex h-11 w-11 items-center justify-center"
        >
          <Star
            size={25}
            strokeWidth={1.6}
            aria-hidden
            className={n <= (value ?? 0) ? 'fill-[#1d1d1f] text-[#1d1d1f]' : 'text-[#b0b0b5]'}
          />
        </button>
      ))}
    </div>
  )
}
