import { useState } from 'react'
import { ChevronRight, Lock, Mail, Plus } from 'lucide-react'
import type { MailboxActions } from '../hooks/useMailbox'
import { daysBetween, todayKey } from '../types/compass'
import { isYearly } from '../lib/mailboxSchedule'
import { MailboxComposeSheet, type ComposeMode } from './MailboxComposeSheet'
import { MailboxBucketList } from './MailboxBucketList'
import { MailboxMandalart } from './MailboxMandalart'
import { MailboxOverview, MailboxQuestionLog, topicOf } from './MailboxOverview'
import { MailboxLetterPage } from './MailboxLetterPage'
import { MailboxQuestionPage } from './MailboxQuestionPage'
import { ConfirmDialog, formatDate, primaryButton } from './mailboxUi'

type Page =
  | { name: 'home' }
  /** queue: questions still to go when answering several in a row */
  | { name: 'question'; id: string; queue?: string[]; total?: number }
  | { name: 'letter'; id: string }

type Tab = 'yearly' | 'bucket' | 'mandalart' | 'questions' | 'letters'

const TABS: { id: Tab; label: string }[] = [
  { id: 'yearly', label: 'Yearly reflection' },
  { id: 'bucket', label: 'Bucket list' },
  { id: 'mandalart', label: 'Mandalart' },
  { id: 'questions', label: 'Questions' },
  { id: 'letters', label: 'Letters' },
]

export function MailboxView({
  mailbox,
  onOpenBest,
}: {
  mailbox: MailboxActions
  onOpenBest: (year: number) => void
}) {
  const [page, setPageState] = useState<Page>({ name: 'home' })
  const [tab, setTab] = useState<Tab>('yearly')
  const [topic, setTopic] = useState<string | null>(null)
  const [onlyEmpty, setOnlyEmpty] = useState(false)
  const [view, setView] = useState(() => todayKey().slice(0, 4))
  const [compose, setCompose] = useState<ComposeMode | null>(null)
  const [deletingLetter, setDeletingLetter] = useState<string | null>(null)

  const setPage = (next: Page) => {
    setPageState(next)
    window.scrollTo(0, 0)
  }
  const goHome = () => setPage({ name: 'home' })

  const { dueLetters, waitingLetters } = mailbox
  const dueYearly = mailbox.duePrompts.filter(isYearly)
  /** One by one follows the chosen topic. */
  const toAnswer = dueYearly.filter((p) => topic === null || topicOf(p) === topic)
  const today = todayKey()
  const openedLetters = mailbox.letters
    .filter((l) => l.kind === 'scheduled_letter' && l.openedAt)
    .sort((a, b) => b.deliverOn.localeCompare(a.deliverOn))
  const hasAnswers = mailbox.letters.some((l) => l.kind === 'prompt_answer')
  const hasQuestions = mailbox.prompts.some((p) => p.isActive && isYearly(p))
  const waiting: Record<Tab, number> = {
    yearly: dueYearly.length,
    bucket: 0,
    mandalart: 0,
    questions: mailbox.duePrompts.length - dueYearly.length,
    letters: dueLetters.length,
  }
  const hasLetters = dueLetters.length + waitingLetters.length + openedLetters.length > 0

  const begin = () => {
    const queue = toAnswer.map((p) => p.id)
    const [first, ...rest] = queue
    if (first) setPage({ name: 'question', id: first, queue: rest, total: queue.length })
  }

  const lookBack = () => {
    const letter = mailbox.randomSurpriseLetter()
    if (!letter) return
    if (letter.promptId) setPage({ name: 'question', id: letter.promptId })
    else setPage({ name: 'letter', id: letter.id })
  }

  const prompt =
    page.name === 'question' ? mailbox.prompts.find((p) => p.id === page.id) : undefined
  const letter = page.name === 'letter' ? mailbox.letters.find((l) => l.id === page.id) : undefined

  return (
    <div className="mailbox-page min-h-screen px-5 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pt-6 sm:px-8 sm:pt-12">
      <div
        className={`mx-auto ${
          page.name !== 'home' ? 'max-w-[680px]' : tab === 'mandalart' || (tab === 'yearly' && view === 'all') ? 'max-w-[1160px]' : 'max-w-[760px]'
        }`}
      >
        {mailbox.syncError && (
          <p role="status" className="mb-6 text-[13px] text-[#6e6e73]">
            Not synced yet. Your writing is saved on this device. ({mailbox.syncError})
          </p>
        )}

        {page.name === 'question' && prompt ? (
          <MailboxQuestionPage
            key={prompt.id}
            mailbox={mailbox}
            prompt={prompt}
            onBack={goHome}
            progress={
              page.queue && page.total && page.total > 1
                ? { index: page.total - page.queue.length, total: page.total }
                : undefined
            }
            onNext={
              page.queue
                ? () => {
                    const [next, ...rest] = page.queue ?? []
                    if (next) setPage({ name: 'question', id: next, queue: rest, total: page.total })
                    else goHome()
                  }
                : undefined
            }
          />
        ) : page.name === 'letter' && letter ? (
          <MailboxLetterPage mailbox={mailbox} letter={letter} onBack={goHome} />
        ) : (
          <div className="mailbox-enter">
            <header className="mb-6 flex items-center justify-between gap-4 sm:mb-8">
              <h1 className="whitespace-nowrap text-[34px] font-bold leading-tight tracking-[-0.022em] sm:text-[40px]">
                Mailbox
              </h1>
              <div className="flex items-center gap-2">
                {tab === 'yearly' && toAnswer.length > 1 && (
                  <button
                    type="button"
                    onClick={begin}
                    className="min-h-11 shrink-0 whitespace-nowrap px-3 text-[15px] text-[#0066cc]"
                  >
                    One by one
                  </button>
                )}
              {tab !== 'bucket' && tab !== 'mandalart' && (
              <button
                type="button"
                onClick={() => setCompose(tab === 'letters' ? 'letter' : 'question')}
                aria-label="New question or letter"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#1d1d1f] transition active:scale-95"
              >
                <Plus size={21} strokeWidth={2} />
              </button>
              )}
              </div>
            </header>

            <nav
              aria-label="Mailbox sections"
              className="mb-7 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-[#d2d2d7] [scrollbar-width:none] sm:gap-8"
            >
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-current={tab === t.id ? 'page' : undefined}
                  onClick={() => setTab(t.id)}
                  className={`flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 text-[16px] font-medium transition-colors sm:text-[17px] ${
                    tab === t.id
                      ? 'border-[#1d1d1f]'
                      : 'border-transparent text-[#6e6e73] hover:text-[#1d1d1f]'
                  }`}
                >
                  {t.id === 'yearly' ? (
                    <span>
                      Yearly<span className="max-sm:sr-only"> reflection</span>
                    </span>
                  ) : (
                    t.label
                  )}
                  {waiting[t.id] > 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#007AFF]">
                      <span className="sr-only">Something is waiting</span>
                    </span>
                  )}
                </button>
              ))}
            </nav>

            {tab === 'yearly' && !hasQuestions && !mailbox.loading && (
              <section className="mb-10 rounded-[28px] bg-white px-6 py-10 sm:px-10 sm:py-12">
                <h2 className="text-[26px] font-semibold leading-[1.2] tracking-[-0.018em] sm:text-[32px]">
                  Same questions, every year.
                </h2>
                <p className="mt-3 max-w-[30rem] text-[17px] leading-relaxed text-[#6e6e73]">
                  Choose what to ask yourself. Each year your answers line up, so you can see what
                  changed.
                </p>
                <button
                  type="button"
                  onClick={() => setCompose('set')}
                  className={`mt-8 ${primaryButton}`}
                >
                  Choose questions
                </button>
              </section>
            )}

            {tab === 'yearly' && hasQuestions && (
              <MailboxOverview
                mailbox={mailbox}
                view={view}
                onViewChange={setView}
                onOpenBest={onOpenBest}
                topic={topic}
                onTopicChange={setTopic}
                onlyEmpty={onlyEmpty}
                onOnlyEmptyChange={setOnlyEmpty}
                onOpen={(id) => setPage({ name: 'question', id })}
              />
            )}

            {tab === 'bucket' && <MailboxBucketList />}
            {tab === 'mandalart' && <MailboxMandalart />}

            {tab === 'questions' && (
              <MailboxQuestionLog
                mailbox={mailbox}
                onOpen={(id) => setPage({ name: 'question', id })}
                onlyEmpty={onlyEmpty}
                onOnlyEmptyChange={setOnlyEmpty}
              />
            )}

            {tab === 'letters' && !hasLetters && (
              <section className="mb-10 rounded-[28px] bg-white px-6 py-10 sm:px-10 sm:py-12">
                <h2 className="text-[26px] font-semibold leading-[1.2] tracking-[-0.018em]">
                  Write to future you.
                </h2>
                <p className="mt-3 text-[17px] leading-relaxed text-[#6e6e73]">
                  The letter stays sealed until the day you choose.
                </p>
                <button
                  type="button"
                  onClick={() => setCompose('letter')}
                  className={`mt-8 ${primaryButton}`}
                >
                  Write a letter
                </button>
              </section>
            )}

            {tab === 'letters' && hasLetters && (
              <Group
                title="Letters"
                action={
                  <button
                    type="button"
                    onClick={() => setCompose('letter')}
                    className="-my-2 py-2 text-[15px] text-[#0066cc]"
                  >
                    Write a letter
                  </button>
                }
              >
                {dueLetters.map((l) => (
                  <Row
                    key={l.id}
                    title="A letter from past you"
                    meta={`Written ${formatDate(l.writtenOn)}`}
                    trailing={<Mail size={18} className="text-[#0066cc]" />}
                    onClick={() => setPage({ name: 'letter', id: l.id })}
                  />
                ))}
                {waitingLetters.map((l) => {
                  const days = daysBetween(today, l.deliverOn)
                  return (
                    <li key={l.id} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                      <div className="min-w-0 flex-1">
                        <p className="text-[17px] leading-snug">Sealed letter</p>
                        <p className="mt-1 text-[14px] text-[#6e6e73]">
                          Opens {formatDate(l.deliverOn)}, in {days} {days === 1 ? 'day' : 'days'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeletingLetter(l.id)}
                        className="-my-2 py-2 text-[14px] text-[#6e6e73] hover:text-[#d70015]"
                      >
                        Delete
                      </button>
                      <Lock size={16} className="text-[#86868b]" aria-hidden />
                    </li>
                  )
                })}
                {openedLetters.map((l) => (
                  <Row
                    key={l.id}
                    title={l.body}
                    meta={`Written ${formatDate(l.writtenOn)}`}
                    onClick={() => setPage({ name: 'letter', id: l.id })}
                  />
                ))}
              </Group>
            )}

            {(tab === 'yearly' || tab === 'questions') && hasAnswers && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={lookBack}
                  className="px-4 py-3 text-[15px] text-[#0066cc]"
                >
                  Surprise me with an old answer
                </button>
              </div>
            )}
            {mailbox.loading && !hasQuestions && (
              <p className="text-center text-[15px] text-[#6e6e73]">Loading…</p>
            )}
          </div>
        )}
      </div>

      {compose && (
        <MailboxComposeSheet
          initialMode={compose}
          initialSection={tab === 'questions' ? 'general' : 'yearly'}
          existing={mailbox.prompts.map((p) => p.body)}
          onClose={() => setCompose(null)}
          onSendLetter={(body, deliverInDays) =>
            void mailbox.sendScheduledLetter({ body, deliverInDays })
          }
          onCreateQuestions={(bodies, days, askOn) => {
            mailbox.createQuestions(bodies, days, askOn)
            setTab(isYearly({ cadenceDays: days }) ? 'yearly' : 'questions')
          }}
        />
      )}
      {deletingLetter && (
        <ConfirmDialog
          title="Delete this sealed letter?"
          message="It will be removed from all your devices, unopened."
          action="Delete letter"
          onCancel={() => setDeletingLetter(null)}
          onConfirm={() => {
            void mailbox.deleteLetter(deletingLetter).catch(() => {})
            setDeletingLetter(null)
          }}
        />
      )}
    </div>
  )
}

function Group({
  title,
  action,
  children,
}: {
  title: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex items-baseline justify-between gap-4 px-1">
        <h2 className="text-[22px] font-semibold tracking-[-0.015em]">{title}</h2>
        {action}
      </div>
      <ul className="divide-y divide-[#e8e8ed] overflow-hidden rounded-[22px] bg-white">
        {children}
      </ul>
    </section>
  )
}

function Row({
  title,
  meta,
  trailing,
  onClick,
}: {
  title: string
  meta: string
  trailing?: React.ReactNode
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-[#fafafc] active:bg-[#f0f0f3] sm:px-6"
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[17px] leading-snug">{title}</span>
          <span className="mt-1 block text-[14px] text-[#6e6e73]">{meta}</span>
        </span>
        {trailing}
        <ChevronRight size={18} className="shrink-0 text-[#b0b0b5]" aria-hidden />
      </button>
    </li>
  )
}
