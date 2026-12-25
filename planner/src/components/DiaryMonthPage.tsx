import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

/** A whole scrapbook page for a month; tap to read it full size. */
export function DiaryMonthPage({ src, label }: { src: string; label: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open ${label} full size`}
        className="mx-auto block w-full max-w-[920px] cursor-zoom-in overflow-hidden rounded-2xl border border-hairline bg-white shadow-sm"
      >
        <img src={src} alt={`${label} photo diary page`} className="block h-auto w-full" />
      </button>
      {open && <FullPage src={src} label={label} onClose={() => setOpen(false)} />}
    </>
  )
}

function FullPage({ src, label, onClose }: { src: string; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-auto bg-white p-0"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="fixed right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-[#1C1C1E] text-white shadow-lg"
      >
        <X size={20} />
      </button>
      <img src={src} alt={`${label} photo diary page`} className="mx-auto block w-[max(100%,1100px)] max-w-none xl:w-[1536px]" />
    </dialog>
  )
}
