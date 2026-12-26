import { todayKey } from '../types/compass'
import { monthName } from '../components/MonthPicker'

/** When something is meant to happen: null is someday, "2027" a year, "2026-12" a month. */
export type Plan = string | null

export const thisMonth = () => todayKey().slice(0, 7)
export const thisYear = () => todayKey().slice(0, 4)

/** A month that has passed without it happening carries over to this one. */
export const isThisMonth = (plan: Plan) => plan !== null && plan.length === 7 && plan <= thisMonth()

export function planLabel(plan: Plan, style: 'long' | 'short' = 'long'): string {
  if (!plan) return 'Someday'
  if (plan.length === 4) return plan
  if (isThisMonth(plan)) return 'This month'
  return monthName(plan, style)
}

export function planChoices(current: Plan): { value: string; label: string }[] {
  const year = Number(thisYear())
  const month = Number(thisMonth().slice(5))
  const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`
  const values: Plan[] = [
    null,
    thisMonth(),
    next,
    ...Array.from({ length: 6 }, (_, i) => String(year + i)),
  ]
  const shown = isThisMonth(current) ? thisMonth() : current
  if (!values.includes(shown)) values.push(shown)
  const extra: Record<string, string> = {
    [year]: `This year (${year})`,
    [year + 1]: `Next year (${year + 1})`,
  }
  return values.map((v) => ({ value: v ?? '', label: extra[v ?? ''] ?? planLabel(v) }))
}
