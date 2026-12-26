import { CalendarPlus, ChevronDown } from 'lucide-react'
import { isThisMonth, planChoices, planLabel, thisMonth, type Plan } from './plan'

export function PlanSelect({
  value,
  label,
  onChange,
  quiet = false,
}: {
  value: Plan
  label: string
  onChange: (plan: Plan) => void
  /** Small and light, for the end of a row. */
  quiet?: boolean
}) {
  return (
    <span
      className={`relative flex shrink-0 items-center gap-1 rounded-full focus-within:shadow-[0_0_0_2px_#0071e3] ${
        quiet
          ? `min-h-11 px-2 text-[14px] ${isThisMonth(value) ? 'font-medium text-[#0066cc]' : 'text-[#6e6e73]'}`
          : 'min-h-11 bg-[#f5f5f7] pl-4 pr-3 text-[16px]'
      }`}
    >
      {quiet && !value ? (
        <CalendarPlus size={19} className="mx-1.5 text-[#86868b]" aria-hidden />
      ) : (
        <>
          <span aria-hidden>{planLabel(value, quiet ? 'short' : 'long')}</span>
          <ChevronDown size={quiet ? 14 : 16} className="text-[#6e6e73]" aria-hidden />
        </>
      )}
      <select
        aria-label={label}
        value={(isThisMonth(value) ? thisMonth() : value) ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="absolute inset-0 h-full w-full cursor-pointer text-[16px] text-[#1d1d1f] opacity-0"
      >
        {planChoices(value).map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    </span>
  )
}
