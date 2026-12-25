import { useEffect, useRef } from 'react'
import { ChevronLeft } from 'lucide-react'
import { parseDateKey } from '../lib/weekUtils'

export const primaryButton =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-[#1d1d1f] px-6 text-[16px] font-medium text-white transition active:scale-[0.97] disabled:bg-[#d2d2d7] disabled:active:scale-100'

export const MOODS = ['😔', '😐', '🙂', '😊', '🤩']

export function formatDate(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-2 inline-flex min-h-11 items-center gap-0.5 pr-3 text-[17px] text-[#0066cc]"
    >
      <ChevronLeft size={22} aria-hidden />
      Mailbox
    </button>
  )
}

/** Native dialog: focus stays inside and Esc closes it. */
export function Sheet({
  label,
  onClose,
  small,
  children,
}: {
  label: string
  onClose: () => void
  small?: boolean
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className={`mailbox-enter m-auto w-[calc(100%-2rem)] overflow-hidden rounded-[28px] bg-white p-0 text-[#1d1d1f] shadow-[0_24px_80px_rgba(0,0,0,0.18)] backdrop:bg-black/30 ${
        small
          ? 'max-w-[360px]'
          : 'max-w-[560px] max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none'
      }`}
    >
      {children}
    </dialog>
  )
}

export function ConfirmDialog({
  title,
  message,
  action,
  onCancel,
  onConfirm,
}: {
  title: string
  message: string
  action: string
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Sheet label={title} onClose={onCancel} small>
      <div className="p-6 text-center">
        <h2 className="text-[19px] font-semibold leading-snug">{title}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-[#6e6e73]">{message}</p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-11 rounded-full bg-[#d70015] text-[16px] font-medium text-white"
          >
            {action}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-full bg-[#f5f5f7] text-[16px] font-medium"
          >
            Cancel
          </button>
        </div>
      </div>
    </Sheet>
  )
}
