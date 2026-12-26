import { addDays, daysBetween, todayKey } from '../types/compass'

/** Presets are stored as days (existing column) but step by calendar month, so "yearly" keeps its date. */
export const MAILBOX_CADENCES = [
  { days: 365, months: 12, label: 'Every year' },
  // Also yearly, but for a general question: 365 is what marks the yearly reflection set.
  { days: 366, months: 12, label: 'Every year' },
  { days: 180, months: 6, label: 'Every 6 months' },
  { days: 90, months: 3, label: 'Every 3 months' },
  { days: 30, months: 1, label: 'Every month' },
] as const

/** Yearly reflection is the set asked every year; every other cadence is a general question. */
export const YEARLY_DAYS = 365
/** A logged question that never comes due. The columns are required, so "never" is a far date. */
export const NO_REPEAT_DAYS = 36500
export const NEVER_DUE = '9999-12-31'

export const isYearly = (q: { cadenceDays: number }) => q.cadenceDays === YEARLY_DAYS

export const GENERAL_CADENCES = [
  { days: NO_REPEAT_DAYS, label: 'Doesn’t repeat' },
  ...MAILBOX_CADENCES.filter((c) => c.days !== YEARLY_DAYS)
    .map(({ days, label }) => ({ days, label }))
    .reverse(),
]

/** First ask date when a question switches to a new cadence. */
export function dueForCadence(cadenceDays: number, answeredThisYear: boolean): string {
  if (cadenceDays === NO_REPEAT_DAYS) return NEVER_DUE
  const today = todayKey()
  return cadenceDays === YEARLY_DAYS && !answeredThisYear ? today : stepCadence(today, cadenceDays)
}

export function cadenceLabel(days: number): string {
  if (days === NO_REPEAT_DAYS) return 'Doesn’t repeat'
  const preset = MAILBOX_CADENCES.find((c) => c.days === days)
  if (preset) return preset.label
  return days === 1 ? 'Every day' : `Every ${days} days`
}

function addMonths(dateKey: string, months: number): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const lastDay = new Date(y, m - 1 + months + 1, 0).getDate()
  return todayKey(new Date(y, m - 1 + months, Math.min(d, lastDay), 12))
}

export function stepCadence(dateKey: string, cadenceDays: number): string {
  const preset = MAILBOX_CADENCES.find((c) => c.days === cadenceDays)
  return preset ? addMonths(dateKey, preset.months) : addDays(dateKey, Math.max(1, cadenceDays))
}

/**
 * Next ask date after answering. Keeps the original anniversary when answered late,
 * counts a slightly early answer for the upcoming round, and otherwise leaves the date alone.
 */
export function nextDueAfterAnswer(
  nextDueOn: string,
  cadenceDays: number,
  answeredOn: string,
  today = todayKey(),
): string {
  if (cadenceDays === NO_REPEAT_DAYS) return NEVER_DUE
  if (answeredOn < today && nextDueOn <= today) return nextDueOn // back-filled an older answer
  if (nextDueOn > today) {
    const early = daysBetween(today, nextDueOn) <= cadenceDays / 4
    return early && answeredOn === today ? stepCadence(nextDueOn, cadenceDays) : nextDueOn
  }
  let next = nextDueOn
  while (next <= today) next = stepCadence(next, cadenceDays)
  return next
}

function icsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
}

/** Calendar lines may not exceed 75 bytes; Korean is 3 bytes a character. */
function foldIcs(line: string): string {
  const enc = new TextEncoder()
  let out = ''
  let size = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (size + n > 73) {
      out += '\r\n '
      size = 1
    }
    out += ch
    size += n
  }
  return out
}

/** A repeating all-day event with a 9am alert, so the reminder arrives even when the app is closed. */
export function questionToIcs(q: {
  id: string
  body: string
  cadenceDays: number
  nextDueOn: string
}): string {
  const preset = MAILBOX_CADENCES.find((c) => c.days === q.cadenceDays)
  const rule = preset
    ? preset.months === 12
      ? 'FREQ=YEARLY'
      : `FREQ=MONTHLY;INTERVAL=${preset.months}`
    : `FREQ=DAILY;INTERVAL=${q.cadenceDays}`
  const day = (k: string) => k.replaceAll('-', '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Weekly Planner//Mailbox//EN',
    'BEGIN:VEVENT',
    `UID:mailbox-${q.id}@weekly-planner`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART;VALUE=DATE:${day(q.nextDueOn)}`,
    `DTEND;VALUE=DATE:${day(addDays(q.nextDueOn, 1))}`,
    `RRULE:${rule}`,
    `SUMMARY:${icsText(q.body)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(q.body)}`,
    'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .map(foldIcs)
    .join('\r\n')
}
