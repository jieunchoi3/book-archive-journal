import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export const primary =
  'min-h-12 rounded-full bg-[#1d1d1f] px-6 text-[16px] font-medium text-white transition active:scale-[0.98] disabled:bg-[#e8e8ed] disabled:text-[#6e6e73]'
export const field =
  'mt-1.5 w-full rounded-[14px] bg-[#f5f5f7] px-4 py-3 text-[16px] text-[#1d1d1f] outline-none placeholder:text-[#6e6e73] focus:shadow-[inset_0_0_0_2px_#0071e3]'

export function Sheet({
  title,
  onClose,
  children,
  footer,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = before
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="mailbox-enter m-auto hidden max-h-[min(760px,calc(100dvh-48px))] w-[min(480px,calc(100%-2rem))] flex-col overflow-hidden rounded-[28px] bg-white p-0 text-[#1d1d1f] backdrop:bg-black/40 open:flex max-sm:mb-0 max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <header className="flex shrink-0 items-center justify-between gap-4 pb-2 pl-6 pr-4 pt-4">
        <h2 className="truncate text-[17px] font-semibold">{title}</h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#6e6e73] hover:bg-[#f5f5f7]"
        >
          <X size={20} aria-hidden />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
      {footer && (
        <footer className="shrink-0 border-t border-[#e8e8ed] px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {footer}
        </footer>
      )}
    </dialog>
  )
}

/** A quiet button that asks once more, in place, before it acts. */
export function AskFirst({
  label,
  question,
  yes,
  onYes,
  asking,
  onAsk,
}: {
  label: string
  question: string
  yes: string
  onYes: () => void
  asking: boolean
  onAsk: (asking: boolean) => void
}) {
  if (!asking)
    return (
      <button type="button" onClick={() => onAsk(true)} className="min-h-11 text-[15px] text-[#d70015]">
        {label}
      </button>
    )
  return (
    <div role="alertdialog" aria-label={question} className="w-full rounded-[16px] bg-[#f5f5f7] p-4">
      <p className="text-[15px] leading-relaxed">{question}</p>
      <div className="mt-2 flex gap-6">
        <button
          type="button"
          onClick={onYes}
          className="min-h-11 text-[15px] font-medium text-[#d70015]"
        >
          {yes}
        </button>
        <button type="button" autoFocus onClick={() => onAsk(false)} className="min-h-11 text-[15px]">
          Keep it
        </button>
      </div>
    </div>
  )
}
