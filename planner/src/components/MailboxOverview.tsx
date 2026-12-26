import { useState } from 'react'
import { ChevronDown, Pencil } from 'lucide-react'
import type { MailboxActions } from '../hooks/useMailbox'
import type { MailboxLetter, MailboxPrompt } from '../types/mailbox'
import { todayKey } from '../types/compass'
import {
  GENERAL_CADENCES,
  NEVER_DUE,
  NO_REPEAT_DAYS,
  cadenceLabel,
  dueForCadence,
  isYearly,
} from '../lib/mailboxSchedule'
import { readDraft, writeDraft } from '../lib/mailboxDraft'
import { MailboxBest } from './MailboxBest'
import { ConfirmDialog, MOODS, formatDate } from './mailboxUi'

const yearOf = (l: MailboxLetter) => l.writtenOn.slice(0, 4)

interface Props {
  mailbox: MailboxActions
  /** A year such as "2026", or "all" */
  view: string
  onViewChange: (view: string) => void
  onOpen: (promptId: string) => void
  onOpenBest: (year: number) => void
  /** null = every topic */
  topic: string | null
  onTopicChange: (topic: string | null) => void
  onlyEmpty: boolean
  onOnlyEmptyChange: (only: boolean) => void
}

/** Heading for the questions she wrote herself. */
export const OWN_TOPIC = 'My questions'
export const topicOf = (p: MailboxPrompt) => p.section || OWN_TOPIC

export function MailboxOverview({ mailbox, view, onViewChange, onOpen, onOpenBest, topic, onTopicChange, onlyEmpty, onOnlyEmptyChange }: Props) {
  const today = todayKey()
  const thisYear = today.slice(0, 4)
  const everyPrompt = mailbox.prompts
    .filter((p) => p.isActive && isYearly(p))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const topics = [...new Set(everyPrompt.map(topicOf))]
  const active = topic !== null && topics.includes(topic) ? topic : null
  const prompts = active ? everyPrompt.filter((p) => topicOf(p) === active) : everyPrompt
  const isAnswered = (p: MailboxPrompt) =>
    mailbox.answersForPrompt(p.id).some((a) => yearOf(a) === view)
  const filtering = onlyEmpty && view !== 'all'
  const groups = topics
    .filter((t) => !active || t === active)
    .map((t) => ({ topic: t, items: prompts.filter((p) => topicOf(p) === t) }))
    .filter((g) => !filtering || g.items.some((p) => !isAnswered(p)))
  const ids = new Set(everyPrompt.map((p) => p.id))
  const years = [
    ...new Set([
      thisYear,
      ...mailbox.letters.filter((l) => l.promptId && ids.has(l.promptId)).map(yearOf),
    ]),
  ].sort((a, b) => b.localeCompare(a))
  const answered = prompts.filter(isAnswered).length

  return (
    <section className="mb-12" aria-label="Yearly reflection">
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
          <div className="flex items-center gap-4">
            <p className="text-[15px] tabular-nums text-[#6e6e73]">
              {answered} of {prompts.length} answered
            </p>
            <EmptyFilter
              count={prompts.length - answered}
              on={onlyEmpty}
              onChange={onOnlyEmptyChange}
            />
          </div>
        )}
      </div>

      {view !== 'all' && (
        <MailboxBest
          key={view}
          year={parseInt(view, 10)}
          onOpenTaste={() => onOpenBest(parseInt(view, 10))}
        />
      )}

      {topics.length > 1 && (
        <div role="group" aria-label="Topic" className="mb-6 flex flex-wrap gap-2">
          {[null, ...topics].map((t) => (
            <button
              key={t ?? 'all'}
              type="button"
              aria-pressed={active === t}
              onClick={() => onTopicChange(t)}
              className={`min-h-9 rounded-full px-4 text-[15px] transition-colors ${
                active === t ? 'bg-[#1d1d1f] text-white' : 'bg-white text-[#1d1d1f]'
              }`}
            >
              {t ?? 'All topics'}
            </button>
          ))}
        </div>
      )}

      {filtering && groups.length === 0 && (
        <p className="py-10 text-center text-[17px] text-[#6e6e73]">
          You’ve answered every question here.
        </p>
      )}
      {groups.map((group) => (
      <div key={group.topic} className="mb-9">
      {topics.length > 1 && (
        <div className="mb-3 flex items-baseline justify-between gap-4 px-1">
          <h2 className="text-[20px] font-semibold tracking-[-0.015em]">{group.topic}</h2>
          {view !== 'all' && (
            <span className="shrink-0 text-[15px] tabular-nums text-[#6e6e73]">
              {group.items.filter(isAnswered).length} of {group.items.length}
            </span>
          )}
        </div>
      )}
      {view === 'all' ? (
        <AllYears mailbox={mailbox} prompts={group.items} years={years} onOpen={onOpen} />
      ) : (
        <ol className="divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white">
          {group.items.map((p, i) => {
            const answers = mailbox.answersForPrompt(p.id).filter((a) => yearOf(a) === view)
            // Numbers stay the same while filtering.
            if (filtering && answers.length > 0) return null
            const askAgain = view === thisYear && p.nextDueOn <= today
            return (
              <li key={`${p.id}-${view}`} className="flex gap-3 px-5 py-4 sm:gap-5 sm:px-7 sm:py-5">
                <Number n={i + 1} />
                <div className="min-w-0 flex-1">
                  <Question mailbox={mailbox} prompt={p} onOpen={onOpen} />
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
      </div>
      ))}
    </section>
  )
}

/** General questions: a running log, newest first, with every answer underneath. */
export function MailboxQuestionLog({
  mailbox,
  onOpen,
  onlyEmpty,
  onOnlyEmptyChange,
  topic,
  onTopicChange,
}: {
  mailbox: MailboxActions
  onOpen: (promptId: string) => void
  onlyEmpty: boolean
  onOnlyEmptyChange: (only: boolean) => void
  topic: string | null
  onTopicChange: (topic: string | null) => void
}) {
  const [text, setText] = useState('')
  const every = mailbox.prompts
    .filter((p) => p.isActive && !isYearly(p))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  // Her own come first; sets she added keep the order they were written in.
  const topics = [
    ...new Set([
      ...(every.some((p) => !p.section) ? [OWN_TOPIC] : []),
      ...every.map(topicOf),
    ]),
  ]
  const active = topic !== null && topics.includes(topic) ? topic : null
  const prompts = active ? every.filter((p) => topicOf(p) === active) : every
  const empty = prompts.filter((p) => mailbox.answersForPrompt(p.id).length === 0)
  const shown = onlyEmpty ? empty : prompts
  const groups = topics.flatMap((name) => {
    const items = shown.filter((p) => topicOf(p) === name)
    if (name === OWN_TOPIC) items.reverse()
    return items.length ? [{ name, items }] : []
  })

  return (
    <section className="mb-12" aria-label="Questions">
      <form
        className="mb-5 flex items-end gap-3 rounded-[22px] bg-white px-5 py-3 sm:px-7"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          mailbox.createQuestions([text], NO_REPEAT_DAYS, NEVER_DUE)
          setText('')
        }}
      >
        <textarea
          rows={1}
          aria-label="Log a question"
          value={text}
          placeholder="Log a question"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
          className="block min-h-11 min-w-0 flex-1 resize-none bg-transparent py-2 text-[17px] font-semibold leading-[1.6] outline-none [field-sizing:content] placeholder:font-normal placeholder:text-[#86868b]"
        />
        {text.trim() && (
          <button
            type="submit"
            className="mb-1 min-h-9 shrink-0 rounded-full bg-[#1d1d1f] px-4 text-[15px] font-medium text-white transition active:scale-[0.97]"
          >
            Add
          </button>
        )}
      </form>

      {topics.length > 1 && (
        <div role="group" aria-label="Topic" className="mb-4 flex flex-wrap gap-2">
          {[null, ...topics].map((name) => (
            <button
              key={name ?? 'all'}
              type="button"
              aria-pressed={active === name}
              onClick={() => onTopicChange(name)}
              className={`min-h-10 rounded-full px-4 text-[15px] transition-colors ${
                active === name ? 'bg-[#1d1d1f] text-white' : 'bg-white text-[#1d1d1f]'
              }`}
            >
              {name ?? 'All topics'}
            </button>
          ))}
        </div>
      )}
      {(empty.length > 0 || onlyEmpty) && (
        <div className="mb-4 flex justify-end">
          <EmptyFilter count={empty.length} on={onlyEmpty} onChange={onOnlyEmptyChange} />
        </div>
      )}
      {prompts.length > 0 && shown.length === 0 ? (
        <p className="py-10 text-center text-[17px] text-[#6e6e73]">
          You’ve answered every question here.
        </p>
      ) : prompts.length === 0 ? (
        <p className="px-5 text-[16px] text-[#6e6e73] sm:px-7">
          Questions you add here stay out of your yearly reflection.
        </p>
      ) : (
        groups.map((g) => (
          <div key={g.name} className="mb-9">
            {topics.length > 1 && (
              <div className="mb-3 flex items-baseline justify-between gap-4 px-1">
                <h2 className="text-[20px] font-semibold tracking-[-0.015em]">{g.name}</h2>
                <span className="shrink-0 text-[15px] tabular-nums text-[#6e6e73]">
                  {g.items.length}
                </span>
              </div>
            )}
            <ul className="divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white">
              {g.items.map((p) => (
                <LogItem key={p.id} mailbox={mailbox} prompt={p} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  )
}

function LogItem({
  mailbox,
  prompt,
  onOpen,
}: {
  mailbox: MailboxActions
  prompt: MailboxPrompt
  onOpen: (promptId: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [adding, setAdding] = useState(() => readDraft(prompt.id) !== '')
  const answers = mailbox.answersForPrompt(prompt.id)
  const writing = answers.length === 0 || prompt.nextDueOn <= todayKey() || adding
  const earlier = answers.length - 1
  const link = 'min-h-11 text-[15px] text-[#0066cc]'

  return (
    <li className="px-5 py-4 sm:px-7 sm:py-5">
      <Question mailbox={mailbox} prompt={prompt} onOpen={onOpen} />
      <Repeat mailbox={mailbox} prompt={prompt} />
      {writing && (
        <AnswerField
          label={prompt.body}
          draftId={prompt.id}
          onSave={(body) => {
            void mailbox.submitPromptAnswer(prompt.id, body)
            setAdding(false)
          }}
        />
      )}
      {(expanded ? answers : answers.slice(0, 1)).map((a) => (
        <div key={a.id} className="mt-3">
          <p className="text-[14px] text-[#6e6e73]">{formatDate(a.writtenOn)}</p>
          <EditableAnswer answer={a} onSave={(body) => mailbox.editLetter(a.id, body)} />
        </div>
      ))}
      {answers.length > 0 && (
        <div className="-mb-2 mt-1 flex flex-wrap gap-x-6">
          {earlier > 0 && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className={link}
            >
              {expanded
                ? 'Hide earlier answers'
                : `Show ${earlier} earlier ${earlier === 1 ? 'answer' : 'answers'}`}
            </button>
          )}
          {!writing && (
            <button type="button" onClick={() => setAdding(true)} className={link}>
              Add another answer
            </button>
          )}
        </div>
      )}
    </li>
  )
}

function Number({ n }: { n: number }) {
  return (
    <span className="w-6 shrink-0 pt-px text-[15px] leading-[1.6] tabular-nums text-[#6e6e73]">
      {n}
    </span>
  )
}

function EmptyFilter({
  count,
  on,
  onChange,
}: {
  count: number
  on: boolean
  onChange: (on: boolean) => void
}) {
  if (count === 0 && !on) return null
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={`min-h-10 shrink-0 rounded-full px-4 text-[15px] tabular-nums transition-colors ${
        on ? 'bg-[#1d1d1f] text-white' : 'bg-white text-[#1d1d1f]'
      }`}
    >
      Unanswered {count}
    </button>
  )
}

/** How often a general question comes back, changed right in the list. */
function Repeat({ mailbox, prompt }: { mailbox: MailboxActions; prompt: MailboxPrompt }) {
  const preset = GENERAL_CADENCES.some((c) => c.days === prompt.cadenceDays)
  return (
    <span className="relative -my-1 inline-flex min-h-11 items-center gap-1 rounded-full text-[14px] text-[#6e6e73] focus-within:shadow-[0_0_0_2px_#0071e3]">
      <span aria-hidden>{cadenceLabel(prompt.cadenceDays)}</span>
      <ChevronDown size={14} aria-hidden />
      <select
        aria-label={`Repeat: ${prompt.body}`}
        value={prompt.cadenceDays}
        onChange={(e) => {
          const cadenceDays = parseInt(e.target.value, 10)
          mailbox.updateQuestion(prompt.id, {
            cadenceDays,
            nextDueOn: dueForCadence(cadenceDays, true),
          })
        }}
        className="absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0"
      >
        {GENERAL_CADENCES.map((c) => (
          <option key={c.days} value={c.days}>
            {c.label}
          </option>
        ))}
        {!preset && <option value={prompt.cadenceDays}>{cadenceLabel(prompt.cadenceDays)}</option>}
      </select>
    </span>
  )
}

/** The question itself: opens its page, and can be reworded or deleted in place. */
function Question({
  mailbox,
  prompt,
  onOpen,
}: {
  mailbox: MailboxActions
  prompt: MailboxPrompt
  onOpen: (id: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const count = mailbox.answersForPrompt(prompt.id).length
  const save = () => {
    const body = draft?.trim()
    if (!body) return
    if (body !== prompt.body) mailbox.updateQuestion(prompt.id, { body })
    setDraft(null)
  }

  if (draft === null)
    return (
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={() => onOpen(prompt.id)}
          className="block min-w-0 flex-1 text-left text-[17px] font-semibold leading-[1.45] hover:text-[#0066cc]"
        >
          {prompt.body}
        </button>
        <button
          type="button"
          aria-label={`Edit question: ${prompt.body}`}
          title="Edit question"
          onClick={() => setDraft(prompt.body)}
          className="-my-2.5 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-[#86868b] hover:text-[#1d1d1f]"
        >
          <Pencil size={15} aria-hidden />
        </button>
      </div>
    )

  return (
    <div>
      <textarea
        autoFocus
        rows={1}
        aria-label="Edit question"
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, ' '))}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            e.preventDefault()
            save()
          }
          if (e.key === 'Escape') setDraft(null)
        }}
        className="block w-full resize-none rounded-2xl bg-[#f5f5f7] p-3 text-[17px] font-semibold leading-[1.45] outline-none [field-sizing:content]"
      />
      <div className="mt-1 flex gap-6 text-[15px]">
        <button
          type="button"
          disabled={!draft.trim()}
          onClick={save}
          className="min-h-11 text-[#0066cc] disabled:opacity-40"
        >
          Save
        </button>
        <button type="button" onClick={() => setDraft(null)} className="min-h-11 text-[#6e6e73]">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className="ml-auto min-h-11 text-[#d70015]"
        >
          Delete question
        </button>
      </div>
      {deleting && (
        <ConfirmDialog
          title="Delete this question?"
          message={
            count
              ? `Its ${count} ${count === 1 ? 'answer' : 'answers'} will be deleted too. This can’t be undone.`
              : 'This can’t be undone.'
          }
          action="Delete question"
          onCancel={() => setDeleting(false)}
          onConfirm={() => {
            setDeleting(false)
            void mailbox
              .deletePrompt(prompt.id)
              .then(() => writeDraft(prompt.id, ''))
              .catch(() => {})
          }}
        />
      )}
    </div>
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
                    <Question mailbox={mailbox} prompt={p} onOpen={onOpen} />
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
                <Question mailbox={mailbox} prompt={p} onOpen={onOpen} />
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
