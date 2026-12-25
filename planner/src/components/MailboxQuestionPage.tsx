import { useState } from 'react'
import type { MailboxActions } from '../hooks/useMailbox'
import type { MailboxLetter, MailboxPrompt } from '../types/mailbox'
import { todayKey } from '../types/compass'
import {
  GENERAL_CADENCES,
  NO_REPEAT_DAYS,
  YEARLY_DAYS,
  cadenceLabel,
  dueForCadence,
  isYearly,
  questionToIcs,
} from '../lib/mailboxSchedule'
import { readDraft, writeDraft } from '../lib/mailboxDraft'
import { BackButton, ConfirmDialog, MOODS, formatDate, primaryButton } from './mailboxUi'

interface Props {
  mailbox: MailboxActions
  prompt: MailboxPrompt
  onBack: () => void
  progress?: { index: number; total: number }
  onNext?: () => void
}

export function MailboxQuestionPage({ mailbox, prompt, onBack, progress, onNext }: Props) {
  const today = todayKey()
  const answers = mailbox.answersForPrompt(prompt.id)
  const due = prompt.nextDueOn <= today
  const [writing, setWriting] = useState(due || answers.length === 0)
  const [text, setText] = useState(() => readDraft(prompt.id))
  const [date, setDate] = useState(today)
  const [feeling, setFeeling] = useState<number | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const [deleting, setDeleting] = useState<'question' | MailboxLetter | null>(null)

  const save = () => {
    if (!text.trim()) return
    void mailbox.submitPromptAnswer(prompt.id, text, feeling, date)
    writeDraft(prompt.id, '')
    setText('')
    setFeeling(null)
    setDate(today)
    setWriting(false)
    setJustSaved(true)
  }

  return (
    <div className="mailbox-enter">
      <div className="flex items-center justify-between">
        <BackButton onClick={onBack} />
        {progress && (
          <span className="text-[15px] tabular-nums text-[#6e6e73]">
            {progress.index} of {progress.total}
          </span>
        )}
      </div>

      <h1 className="mt-6 text-[32px] font-semibold leading-[1.14] tracking-[-0.022em] sm:mt-10 sm:text-[44px]">
        {prompt.body}
      </h1>

      {writing ? (
        <section className="mt-8 rounded-[28px] bg-white p-6 sm:mt-10 sm:p-8">
          <textarea
            aria-label="Your answer"
            autoFocus
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              writeDraft(prompt.id, e.target.value)
            }}
            placeholder="Take your time."
            className="block min-h-[200px] w-full resize-none bg-transparent text-[19px] leading-[1.6] outline-none [field-sizing:content] placeholder:text-[#86868b]"
          />
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-[#e8e8ed] pt-4">
            <div className="flex" role="group" aria-label="Mood, optional">
              {MOODS.map((m, i) => (
                <button
                  key={m}
                  type="button"
                  aria-label={`Mood ${i + 1} of 5`}
                  aria-pressed={feeling === i + 1}
                  onClick={() => setFeeling(feeling === i + 1 ? null : i + 1)}
                  className={`flex h-11 w-10 items-center justify-center text-[21px] transition ${
                    feeling === i + 1 ? 'scale-110' : 'opacity-40 grayscale hover:opacity-80'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <input
              type="date"
              aria-label="Answer date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value && e.target.value <= today ? e.target.value : today)}
              className="min-h-11 bg-transparent text-[16px] text-[#6e6e73]"
            />
            <div className="ml-auto flex items-center gap-1">
              {(onNext || answers.length > 0) && (
                <button
                  type="button"
                  onClick={onNext ?? (() => setWriting(false))}
                  className="min-h-11 px-4 text-[16px] text-[#0066cc]"
                >
                  {onNext ? 'Skip' : 'Cancel'}
                </button>
              )}
              <button type="button" disabled={!text.trim()} onClick={save} className={primaryButton}>
                Save
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="mt-7 flex flex-wrap items-center gap-2">
          {justSaved && onNext ? (
            <button type="button" onClick={onNext} className={primaryButton}>
              {progress && progress.index < progress.total ? 'Next question' : 'Done'}
            </button>
          ) : (
            <button type="button" onClick={() => setWriting(true)} className={primaryButton}>
              Add an answer
            </button>
          )}
          {justSaved && (
            <p role="status" className="px-3 text-[15px] text-[#6e6e73]">
              {prompt.cadenceDays === NO_REPEAT_DAYS
                ? 'Saved.'
                : `Saved. You’ll be asked again ${formatDate(prompt.nextDueOn)}.`}
            </p>
          )}
        </div>
      )}

      {        answers.length > 0 && (
          <ol className="mt-12 sm:mt-16" aria-label="Answers by year">
            {answers.map((a, i) => (
              <Answer
                key={a.id}
                answer={a}
                showYear={i === 0 || answers[i - 1].writtenOn.slice(0, 4) !== a.writtenOn.slice(0, 4)}
                onEdit={(body) => mailbox.editLetter(a.id, body)}
                onDelete={() => setDeleting(a)}
              />
            ))}
          </ol>
        )}

      {!progress && (
        <Settings mailbox={mailbox} prompt={prompt} onDelete={() => setDeleting('question')} />
      )}

      {deleting && (
        <ConfirmDialog
          title={deleting === 'question' ? 'Delete this question?' : 'Delete this answer?'}
          message={
            deleting === 'question'
              ? answers.length
                ? `Its ${answers.length} ${answers.length === 1 ? 'answer' : 'answers'} will be deleted too, on all your devices.`
                : 'It will be removed from all your devices.'
              : `Your answer from ${formatDate(deleting.writtenOn)} will be removed from all your devices.`
          }
          action={deleting === 'question' ? 'Delete question' : 'Delete answer'}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            if (deleting === 'question') {
              void mailbox.deletePrompt(prompt.id).catch(() => {})
              writeDraft(prompt.id, '')
              onBack()
            } else {
              void mailbox.deleteLetter(deleting.id).catch(() => {})
            }
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}

function Answer({
  answer,
  showYear,
  onEdit,
  onDelete,
}: {
  answer: MailboxLetter
  showYear: boolean
  onEdit: (body: string) => void
  onDelete: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [year] = answer.writtenOn.split('-')
  const link = '-my-2 py-2 text-[14px] text-[#6e6e73] hover:text-[#1d1d1f]'
  return (
    <li
      className={`grid gap-x-8 gap-y-2 pb-9 sm:grid-cols-[104px_minmax(0,1fr)] ${
        showYear ? 'border-t border-[#d2d2d7] pt-7' : ''
      }`}
    >
      <p className="text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums sm:pt-1">
        {showYear ? year : ''}
      </p>
      <div>
        {draft === null ? (
          <p className="whitespace-pre-wrap text-[19px] leading-[1.6]">{answer.body}</p>
        ) : (
          <textarea
            aria-label={`Edit answer from ${year}`}
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="block min-h-[120px] w-full resize-none rounded-2xl bg-white p-4 text-[19px] leading-[1.6] outline-none [field-sizing:content]"
          />
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 text-[14px] text-[#6e6e73]">
          <span>
            {formatDate(answer.writtenOn)}
            {answer.feeling ? ` ${MOODS[answer.feeling - 1] ?? ''}` : ''}
          </span>
          {draft === null ? (
            <>
              <button type="button" className={link} onClick={() => setDraft(answer.body)}>
                Edit
              </button>
              <button type="button" className={link} onClick={onDelete}>
                Delete
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!draft.trim()}
                className="-my-2 py-2 text-[14px] text-[#0066cc] disabled:opacity-40"
                onClick={() => {
                  onEdit(draft)
                  setDraft(null)
                }}
              >
                Save
              </button>
              <button type="button" className={link} onClick={() => setDraft(null)}>
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  )
}

function Settings({
  mailbox,
  prompt,
  onDelete,
}: {
  mailbox: MailboxActions
  prompt: MailboxPrompt
  onDelete: () => void
}) {
  const supported = typeof Notification !== 'undefined'
  const [permission, setPermission] = useState(supported ? Notification.permission : 'denied')
  const row = 'flex min-h-[56px] items-center justify-between gap-4 px-5 text-[17px] sm:px-6'
  const yearly = isYearly(prompt)
  const repeats = prompt.cadenceDays !== NO_REPEAT_DAYS
  const setCadence = (cadenceDays: number) => {
    const thisYear = todayKey().slice(0, 4)
    const answered = mailbox
      .answersForPrompt(prompt.id)
      .some((a) => a.writtenOn.startsWith(thisYear))
    mailbox.updateQuestion(prompt.id, {
      cadenceDays,
      nextDueOn: dueForCadence(cadenceDays, answered),
    })
  }
  const isPreset = GENERAL_CADENCES.some((c) => c.days === prompt.cadenceDays)

  const addToCalendar = () => {
    const url = URL.createObjectURL(
      new Blob([questionToIcs(prompt)], { type: 'text/calendar;charset=utf-8' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'mailbox-question.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <section className="mt-10" aria-label="Question settings">
      <div className="divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white">
        <label className={row}>
          Section
          <select
            value={yearly ? 'yearly' : 'general'}
            onChange={(e) => setCadence(e.target.value === 'yearly' ? YEARLY_DAYS : NO_REPEAT_DAYS)}
            className="min-h-11 bg-transparent text-right text-[17px] text-[#6e6e73]"
          >
            <option value="general">General</option>
            <option value="yearly">Yearly reflection</option>
          </select>
        </label>
        {!yearly && (
        <label className={row}>
          Repeat
          <select
            value={prompt.cadenceDays}
            onChange={(e) => setCadence(Number(e.target.value))}
            className="min-h-11 bg-transparent text-right text-[17px] text-[#6e6e73]"
          >
            {GENERAL_CADENCES.map((c) => (
              <option key={c.days} value={c.days}>
                {c.label}
              </option>
            ))}
            {!isPreset && (
              <option value={prompt.cadenceDays}>{cadenceLabel(prompt.cadenceDays)}</option>
            )}
          </select>
        </label>
        )}
        {repeats && (
        <label className={row}>
          Next asked
          <input
            type="date"
            value={prompt.nextDueOn}
            onChange={(e) =>
              e.target.value && mailbox.updateQuestion(prompt.id, { nextDueOn: e.target.value })
            }
            className="min-h-11 bg-transparent text-[17px] text-[#6e6e73]"
          />
        </label>
        )}
        {repeats && (
        <button type="button" onClick={addToCalendar} className={`${row} w-full text-left`}>
          Remind me in Calendar
          <span className="text-[#0066cc]">Add</span>
        </button>
        )}
        {supported && permission !== 'denied' && (
          <button
            type="button"
            disabled={permission === 'granted'}
            onClick={() => void Notification.requestPermission().then(setPermission)}
            className={`${row} w-full text-left`}
          >
            Notify me in the planner
            <span
              className={`shrink-0 ${permission === 'granted' ? 'text-[#6e6e73]' : 'text-[#0066cc]'}`}
            >
              {permission === 'granted' ? 'On' : 'Turn on'}
            </span>
          </button>
        )}
      </div>
      <div className="mt-4 text-center">
        <button
          type="button"
          onClick={onDelete}
          className="px-4 py-3 text-[15px] text-[#6e6e73] hover:text-[#d70015]"
        >
          Delete question
        </button>
      </div>
    </section>
  )
}
