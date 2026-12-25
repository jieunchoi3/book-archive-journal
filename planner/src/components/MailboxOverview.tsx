import { useState } from 'react'
import type { MailboxActions } from '../hooks/useMailbox'
import type { MailboxLetter, MailboxPrompt } from '../types/mailbox'
import { todayKey } from '../types/compass'
import { cadenceLabel } from '../lib/mailboxSchedule'
import { readDraft, writeDraft } from '../lib/mailboxDraft'
import { MOODS } from './mailboxUi'

const yearOf = (l: MailboxLetter) => l.writtenOn.slice(0, 4)

interface Props {
  mailbox: MailboxActions
  /** A year such as "2026", or "all" */
  view: string
  onViewChange: (view: string) => void
  onOpen: (promptId: string) => void
}

export function MailboxOverview({ mailbox, view, onViewChange, onOpen }: Props) {
  const today = todayKey()
  const thisYear = today.slice(0, 4)
  // Yearly questions first, each group in the order they were added.
  const prompts = mailbox.prompts
    .filter((p) => p.isActive)
    .sort((a, b) => b.cadenceDays - a.cadenceDays || a.createdAt.localeCompare(b.createdAt))
  const ids = new Set(prompts.map((p) => p.id))
  const years = [
    ...new Set([
      thisYear,
      ...mailbox.letters.filter((l) => l.promptId && ids.has(l.promptId)).map(yearOf),
    ]),
  ].sort((a, b) => b.localeCompare(a))
  const answered = prompts.filter((p) =>
    mailbox.answersForPrompt(p.id).some((a) => yearOf(a) === view),
  ).length

  return (
    <section className="mb-12" aria-label="Questions">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div
          role="group"
          aria-label="Year"
          className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-[#e8e8ed] p-1 [scrollbar-width:none]"
        >
          {[...years, 'all'].map((y) => (
            <button
              key={y}
              type="button"
              aria-pressed={view === y}
              onClick={() => onViewChange(y)}
              className={`min-h-9 shrink-0 rounded-full px-4 text-[15px] font-medium tabular-nums transition-colors ${
                view === y ? 'bg-white shadow-[0_1px_4px_rgba(0,0,0,0.1)]' : 'text-[#6e6e73]'
              }`}
            >
              {y === 'all' ? 'All years' : y}
            </button>
          ))}
        </div>
        {view !== 'all' && (
          <p className="text-[15px] tabular-nums text-[#6e6e73]">
            {answered} of {prompts.length} answered
          </p>
        )}
      </div>

      {view === 'all' ? (
        <AllYears mailbox={mailbox} prompts={prompts} years={years} onOpen={onOpen} />
      ) : (
        <ol className="divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white">
          {prompts.map((p, i) => {
            const answers = mailbox.answersForPrompt(p.id).filter((a) => yearOf(a) === view)
            const askAgain = view === thisYear && p.nextDueOn <= today
            return (
              <li key={`${p.id}-${view}`} className="flex gap-3 px-5 py-4 sm:gap-5 sm:px-7 sm:py-5">
                <Number n={i + 1} />
                <div className="min-w-0 flex-1">
                  <Question prompt={p} onOpen={onOpen} />
                  {answers.map((a) => (
                    <EditableAnswer
                      key={a.id}
                      answer={a}
                      onSave={(body) => mailbox.editLetter(a.id, body)}
                    />
                  ))}
                  {(answers.length === 0 || askAgain) && (
                    <AnswerField
                      label={p.body}
                      draftId={p.id}
                      draftYear={view === thisYear ? undefined : view}
                      onSave={(body) =>
                        void mailbox.submitPromptAnswer(
                          p.id,
                          body,
                          null,
                          view === thisYear ? today : `${view}-12-31`,
                        )
                      }
                    />
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

function Number({ n }: { n: number }) {
  return (
    <span className="w-6 shrink-0 pt-px text-[15px] leading-[1.6] tabular-nums text-[#6e6e73]">
      {n}
    </span>
  )
}

function Question({ prompt, onOpen }: { prompt: MailboxPrompt; onOpen: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(prompt.id)}
      className="block text-left text-[17px] font-semibold leading-[1.45] hover:text-[#0066cc]"
    >
      {prompt.body}
      {prompt.cadenceDays !== 365 && (
        <span className="ml-2 text-[14px] font-normal text-[#6e6e73]">
          {cadenceLabel(prompt.cadenceDays)}
        </span>
      )}
    </button>
  )
}

function AnswerField({
  label,
  draftId,
  draftYear,
  onSave,
}: {
  label: string
  draftId: string
  draftYear?: string
  onSave: (body: string) => void
}) {
  const [text, setText] = useState(() => readDraft(draftId, draftYear))
  const save = () => {
    if (!text.trim()) return
    onSave(text)
    writeDraft(draftId, '', draftYear)
    setText('')
  }
  return (
    <div className="mt-1 flex items-end gap-3">
      <textarea
        rows={1}
        aria-label={`Answer: ${label}`}
        value={text}
        placeholder="Write an answer"
        onChange={(e) => {
          setText(e.target.value)
          writeDraft(draftId, e.target.value, draftYear)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) save()
        }}
        className="block min-h-11 min-w-0 flex-1 resize-none bg-transparent py-2 text-[17px] leading-[1.6] outline-none [field-sizing:content] placeholder:text-[#86868b]"
      />
      {text.trim() && (
        <button
          type="button"
          onClick={save}
          className="mb-1 min-h-9 shrink-0 rounded-full bg-[#1d1d1f] px-4 text-[15px] font-medium text-white transition active:scale-[0.97]"
        >
          Save
        </button>
      )}
    </div>
  )
}

function EditableAnswer({
  answer,
  onSave,
}: {
  answer: MailboxLetter
  onSave: (body: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  if (draft === null)
    return (
      <button
        type="button"
        title="Edit"
        onClick={() => setDraft(answer.body)}
        className="mt-1 block w-full whitespace-pre-wrap py-1 text-left text-[17px] leading-[1.6] text-[#424245]"
      >
        {answer.body}
        {answer.feeling ? ` ${MOODS[answer.feeling - 1] ?? ''}` : ''}
      </button>
    )
  return (
    <div className="mt-2">
      <textarea
        autoFocus
        aria-label="Edit answer"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        className="block w-full resize-none rounded-2xl bg-[#f5f5f7] p-3 text-[17px] leading-[1.6] outline-none [field-sizing:content]"
      />
      <div className="mt-1 flex gap-5 text-[15px]">
        <button
          type="button"
          disabled={!draft.trim()}
          onClick={() => {
            onSave(draft)
            setDraft(null)
          }}
          className="min-h-11 text-[#0066cc] disabled:opacity-40"
        >
          Save
        </button>
        <button type="button" onClick={() => setDraft(null)} className="min-h-11 text-[#6e6e73]">
          Cancel
        </button>
      </div>
    </div>
  )
}

function AllYears({
  mailbox,
  prompts,
  years,
  onOpen,
}: {
  mailbox: MailboxActions
  prompts: MailboxPrompt[]
  years: string[]
  onOpen: (id: string) => void
}) {
  const cell = (promptId: string, year: string) =>
    mailbox.answersForPrompt(promptId).filter((a) => yearOf(a) === year)

  return (
    <>
      {/* Wide screens: questions down, years across */}
      <div className="hidden overflow-x-auto rounded-[22px] bg-white md:block">
        <table className="w-full border-collapse text-left align-top">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-[300px] min-w-[260px] bg-white px-7 py-5">
                <span className="sr-only">Question</span>
              </th>
              {years.map((y) => (
                <th
                  key={y}
                  scope="col"
                  className="min-w-[230px] px-5 py-5 text-[22px] font-semibold tracking-[-0.015em] tabular-nums"
                >
                  {y}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {prompts.map((p, i) => (
              <tr key={p.id} className="border-t border-[#e8e8ed]">
                <th scope="row" className="sticky left-0 z-10 bg-white px-7 py-5 align-top font-normal">
                  <div className="flex gap-3">
                    <Number n={i + 1} />
                    <Question prompt={p} onOpen={onOpen} />
                  </div>
                </th>
                {years.map((y) => (
                  <td key={y} className="px-5 py-5 align-top text-[16px] leading-[1.6] text-[#424245]">
                    <AnswerTexts answers={cell(p.id, y)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: years stacked under each question */}
      <ol className="divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white md:hidden">
        {prompts.map((p, i) => {
          const filled = years.filter((y) => cell(p.id, y).length > 0)
          return (
            <li key={p.id} className="flex gap-3 px-5 py-5">
              <Number n={i + 1} />
              <div className="min-w-0 flex-1">
                <Question prompt={p} onOpen={onOpen} />
                {filled.length === 0 && (
                  <p className="mt-2 text-[16px] text-[#86868b]">No answers yet</p>
                )}
                {filled.map((y) => (
                  <div key={y} className="mt-3 flex gap-4 text-[16px] leading-[1.6]">
                    <span className="shrink-0 font-semibold tabular-nums">{y}</span>
                    <div className="min-w-0 text-[#424245]">
                      <AnswerTexts answers={cell(p.id, y)} />
                    </div>
                  </div>
                ))}
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}

function AnswerTexts({ answers }: { answers: MailboxLetter[] }) {
  if (!answers.length) return <span className="text-[#c7c7cc]">–</span>
  return (
    <>
      {answers.map((a) => (
        <p key={a.id} className="whitespace-pre-wrap [&+p]:mt-3">
          {a.body}
          {a.feeling ? ` ${MOODS[a.feeling - 1] ?? ''}` : ''}
        </p>
      ))}
    </>
  )
}
