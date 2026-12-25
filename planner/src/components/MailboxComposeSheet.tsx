import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { YEARLY_QUESTION_SET } from '../data/yearlyQuestions'
import { addDays, daysBetween, todayKey } from '../types/compass'
import {
  GENERAL_CADENCES,
  NEVER_DUE,
  NO_REPEAT_DAYS,
  YEARLY_DAYS,
  stepCadence,
} from '../lib/mailboxSchedule'
import { Sheet, primaryButton } from './mailboxUi'

export type QuestionSection = 'general' | 'yearly'
export type ComposeMode = 'question' | 'set' | 'letter'

const TABS: { mode: ComposeMode; label: string }[] = [
  { mode: 'question', label: 'Question' },
  { mode: 'set', label: 'Ideas' },
  { mode: 'letter', label: 'Letter' },
]

interface Props {
  initialMode: ComposeMode
  initialSection: QuestionSection
  existing: string[]
  onClose: () => void
  onSendLetter: (body: string, deliverInDays: number) => void
  onCreateQuestions: (bodies: string[], cadenceDays: number, firstAskOn: string) => void
}

export function MailboxComposeSheet({
  initialMode,
  initialSection,
  existing,
  onClose,
  onSendLetter,
  onCreateQuestions,
}: Props) {
  const today = todayKey()
  const [mode, setMode] = useState<ComposeMode>(initialMode)
  const [question, setQuestion] = useState('')
  const [letter, setLetter] = useState('')
  const [section, setSection] = useState<QuestionSection>(initialSection)
  const [cadence, setCadence] = useState<number | 'custom'>(NO_REPEAT_DAYS)
  const [customDays, setCustomDays] = useState('45')
  const [askOn, setAskOn] = useState(today)
  const [openOn, setOpenOn] = useState(() => stepCadence(today, 365))
  const [lang, setLang] = useState<'en' | 'ko'>('en')
  const [picked, setPicked] = useState<Set<string>>(new Set())

  const cadenceDays =
    section === 'yearly'
      ? YEARLY_DAYS
      : cadence === 'custom'
        ? Math.floor(Number(customDays))
        : cadence
  const repeats = cadenceDays !== NO_REPEAT_DAYS
  const has = (q: { en: string; ko: string }) => existing.includes(q.en) || existing.includes(q.ko)
  const chosen = YEARLY_QUESTION_SET.flatMap((g) => g.questions).filter((q) => picked.has(q.en))

  const ready =
    mode === 'letter'
      ? letter.trim() !== '' && openOn > today
      : mode === 'set'
        ? chosen.length > 0
        : question.trim() !== '' && cadenceDays >= 1 && (!repeats || askOn !== '')

  const submit = () => {
    if (!ready) return
    if (mode === 'letter') onSendLetter(letter, daysBetween(today, openOn))
    else if (mode === 'set')
      onCreateQuestions(
        chosen.map((q) => q[lang]),
        365,
        today,
      )
    else onCreateQuestions([question], cadenceDays, repeats ? askOn : NEVER_DUE)
    onClose()
  }

  const row = 'flex min-h-[56px] items-center justify-between gap-4 text-[17px]'
  const field = 'min-h-11 bg-transparent text-right text-[17px] text-[#6e6e73]'

  return (
    <Sheet label="New" onClose={onClose}>
      <form
        className="flex max-h-[88dvh] flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="flex items-center gap-3 px-5 pb-3 pt-5 sm:px-7 sm:pt-6">
          <div className="flex min-w-0 flex-1 rounded-full bg-[#f0f0f3] p-1" role="group" aria-label="What to add">
            {TABS.map((t) => (
              <button
                key={t.mode}
                type="button"
                aria-pressed={mode === t.mode}
                onClick={() => setMode(t.mode)}
                className={`min-h-9 flex-1 rounded-full px-2 text-[14px] font-medium transition-colors ${
                  mode === t.mode ? 'bg-white shadow-[0_1px_4px_rgba(0,0,0,0.1)]' : 'text-[#6e6e73]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-9 items-center justify-center text-[#6e6e73]"
          >
            <X size={21} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2 sm:px-8">
          {mode === 'question' && (
            <>
              <textarea
                key="question"
                aria-label="Your question"
                autoFocus
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="What do you want to ask yourself?"
                className="mt-4 block min-h-[130px] w-full resize-none text-[26px] font-semibold leading-[1.25] tracking-[-0.018em] outline-none [field-sizing:content] placeholder:text-[#86868b]"
              />
              <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label="Where it goes">
                {(
                  [
                    ['general', 'General', 'Just to log or think about'],
                    ['yearly', 'Yearly reflection', 'Asked again every year'],
                  ] as const
                ).map(([id, label, hint]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={section === id}
                    onClick={() => setSection(id)}
                    className={`rounded-2xl px-4 py-3 text-left ring-inset transition ${
                      section === id ? 'ring-2 ring-[#1d1d1f]' : 'ring-1 ring-[#d2d2d7]'
                    }`}
                  >
                    <span className="block text-[16px] font-semibold">{label}</span>
                    <span className="mt-0.5 block text-[14px] leading-snug text-[#6e6e73]">
                      {hint}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-4 divide-y divide-[#e8e8ed]">
                {section === 'general' && (
                <label className={row}>
                  Repeat
                  <select
                    value={cadence}
                    onChange={(e) =>
                      setCadence(e.target.value === 'custom' ? 'custom' : Number(e.target.value))
                    }
                    className={field}
                  >
                    {GENERAL_CADENCES.map((c) => (
                      <option key={c.days} value={c.days}>
                        {c.label}
                      </option>
                    ))}
                    <option value="custom">Custom</option>
                  </select>
                </label>
                )}
                {section === 'general' && cadence === 'custom' && (
                  <label className={row}>
                    Days between
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      inputMode="numeric"
                      value={customDays}
                      onChange={(e) => setCustomDays(e.target.value)}
                      className={`${field} w-24`}
                    />
                  </label>
                )}
                {repeats && (
                <label className={row}>
                  First asked
                  <input
                    type="date"
                    min={today}
                    value={askOn}
                    onChange={(e) => setAskOn(e.target.value)}
                    className={field}
                  />
                </label>
                )}
              </div>
            </>
          )}

          {mode === 'set' && (
            <div className="pb-4 pt-3">
              <div className="flex items-center justify-between gap-4">
                <p className="text-[15px] text-[#6e6e73]">Asked every year, starting today.</p>
                <button
                  type="button"
                  onClick={() => setLang(lang === 'en' ? 'ko' : 'en')}
                  className="min-h-11 shrink-0 text-[15px] text-[#0066cc]"
                >
                  {lang === 'en' ? '한국어' : 'English'}
                </button>
              </div>
              {YEARLY_QUESTION_SET.map((group) => (
                <fieldset key={group.en} className="mt-4">
                  <legend className="text-[20px] font-semibold tracking-[-0.015em]">
                    {group[lang]}
                  </legend>
                  <div className="mt-1 divide-y divide-[#e8e8ed]">
                    {group.questions.map((q) => {
                      const added = has(q)
                      const on = added || picked.has(q.en)
                      return (
                        <label
                          key={q.en}
                          className={`flex min-h-[52px] items-center gap-4 py-3 text-[17px] leading-snug ${
                            added ? 'text-[#86868b]' : 'cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="peer sr-only"
                            checked={on}
                            disabled={added}
                            onChange={() =>
                              setPicked((prev) => {
                                const next = new Set(prev)
                                if (!next.delete(q.en)) next.add(q.en)
                                return next
                              })
                            }
                          />
                          <span className="flex-1">{q[lang]}</span>
                          <span
                            aria-hidden
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-[#007AFF] peer-focus-visible:ring-offset-2 ${
                              on
                                ? added
                                  ? 'bg-[#d2d2d7] text-white'
                                  : 'bg-[#1d1d1f] text-white'
                                : 'border-[1.5px] border-[#c7c7cc]'
                            }`}
                          >
                            {on && <Check size={14} strokeWidth={3} />}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          )}

          {mode === 'letter' && (
            <>
              <textarea
                key="letter"
                aria-label="Your letter"
                autoFocus
                value={letter}
                onChange={(e) => setLetter(e.target.value)}
                placeholder="Dear future me,"
                className="mt-4 block min-h-[220px] w-full resize-none text-[19px] leading-[1.6] outline-none [field-sizing:content] placeholder:text-[#86868b]"
              />
              <label className={`${row} mt-4 border-t border-[#e8e8ed]`}>
                Opens on
                <input
                  type="date"
                  min={addDays(today, 1)}
                  value={openOn}
                  onChange={(e) => setOpenOn(e.target.value)}
                  className={field}
                />
              </label>
            </>
          )}
        </div>

        <div className="border-t border-[#e8e8ed] px-6 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-4 sm:px-8 sm:pb-6">
          <button type="submit" disabled={!ready} className={`w-full ${primaryButton}`}>
            {mode === 'letter'
              ? 'Seal letter'
              : mode === 'set'
                ? chosen.length
                  ? `Add ${chosen.length} ${chosen.length === 1 ? 'question' : 'questions'}`
                  : 'Choose questions to add'
                : 'Add question'}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
