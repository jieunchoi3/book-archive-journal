const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString('en-GB', { month: 'long' }),
)

const select =
  'mt-1.5 min-h-[46px] w-full rounded-[14px] border border-[#d2d2d7] bg-white px-3.5 text-[16px] text-[#1d1d1f] outline-none focus:border-[#0071e3]'

/** Year and month only, as "YYYY-MM"; empty until both are chosen. */
export function MonthPicker({
  label,
  year,
  month,
  onChange,
}: {
  label: string
  year: string
  month: string
  onChange: (year: string, month: string) => void
}) {
  const now = new Date()
  const thisYear = now.getFullYear()
  const years = Array.from({ length: thisYear - 1999 }, (_, i) => String(thisYear - i))
  return (
    <fieldset>
      <legend className="text-[14px] text-[#6e6e73]">{label}</legend>
      <div className="grid grid-cols-2 gap-3">
        <select
          aria-label={`${label}: year`}
          value={year}
          onChange={(e) => {
            const y = e.target.value
            const future = Number(y) === thisYear && Number(month) > now.getMonth() + 1
            onChange(y, !y || future ? '' : month)
          }}
          className={select}
        >
          <option value="">Year</option>
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <select
          aria-label={`${label}: month`}
          value={month}
          onChange={(e) => onChange(year, e.target.value)}
          className={select}
        >
          <option value="">Month</option>
          {MONTHS.map((name, i) => (
            <option
              key={name}
              value={String(i + 1).padStart(2, '0')}
              disabled={Number(year) === thisYear && i > now.getMonth()}
            >
              {name}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  )
}

export function monthName(ym: string, style: 'long' | 'short' = 'long'): string {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: style, year: 'numeric' })
}
