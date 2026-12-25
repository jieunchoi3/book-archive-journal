import { useState } from 'react'
import type { MailboxActions } from '../hooks/useMailbox'
import type { MailboxLetter } from '../types/mailbox'
import { BackButton, ConfirmDialog, formatDate, primaryButton } from './mailboxUi'

export function MailboxLetterPage({
  mailbox,
  letter,
  onBack,
}: {
  mailbox: MailboxActions
  letter: MailboxLetter
  onBack: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="mailbox-enter">
      <BackButton onClick={onBack} />
      <article className="mt-5 rounded-[28px] bg-white px-6 py-9 sm:px-12 sm:py-14">
        <h1 className="text-[26px] font-semibold leading-[1.2] tracking-[-0.018em] sm:text-[32px]">
          A letter from past you
        </h1>
        <p className="mt-2 text-[15px] text-[#6e6e73]">Written {formatDate(letter.writtenOn)}</p>
        {letter.openedAt ? (
          <p className="mt-8 whitespace-pre-wrap text-[19px] leading-[1.65]">{letter.body}</p>
        ) : (
          <button
            type="button"
            onClick={() => void mailbox.openScheduledLetter(letter.id)}
            className={`mt-8 ${primaryButton}`}
          >
            Open
          </button>
        )}
      </article>
      {letter.openedAt && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="px-4 py-3 text-[15px] text-[#6e6e73] hover:text-[#d70015]"
          >
            Delete letter
          </button>
        </div>
      )}
      {confirming && (
        <ConfirmDialog
          title="Delete this letter?"
          message="It will be removed from all your devices."
          action="Delete letter"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            void mailbox.deleteLetter(letter.id).catch(() => {})
            onBack()
          }}
        />
      )}
    </div>
  )
}
