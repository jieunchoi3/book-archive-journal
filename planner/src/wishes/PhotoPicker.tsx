import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { pickImageFile } from './clipboardImage'

/** undefined: not changed; null: taken away. */
export type PhotoChange = File | null | undefined

/** Choose, drop or paste a picture. Pasting works anywhere while this is on screen. */
export function PhotoPicker({
  current,
  change,
  onChange,
  label = 'Add a photo',
}: {
  current: string | null
  change: PhotoChange
  onChange: (change: PhotoChange) => void
  label?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const latest = useRef(onChange)
  latest.current = onChange

  useEffect(() => {
    if (!(change instanceof File)) return setPreview(null)
    const url = URL.createObjectURL(change)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [change])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const typing = (e.target as Element | null)?.closest?.('input, textarea')
      if (typing && e.clipboardData?.getData('text/plain')) return
      const file = pickImageFile(e.clipboardData)
      if (!file) return
      e.preventDefault()
      latest.current(file)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [])

  const shown = change === null ? null : (preview ?? current)
  return (
    <div
      className="relative"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const file = pickImageFile(e.dataTransfer)
        if (file) onChange(file)
      }}
    >
      <button
        type="button"
        aria-label={shown ? 'Change photo' : label}
        onClick={() => input.current?.click()}
        className="block w-full overflow-hidden rounded-[18px] bg-[#f5f5f7]"
      >
        {shown ? (
          <img src={shown} alt="" className="max-h-[320px] w-full object-cover" />
        ) : (
          <span className="flex items-center justify-center gap-3 px-4 py-8 text-[15px] text-[#6e6e73]">
            <ImagePlus size={20} aria-hidden />
            {label}, or paste one
          </span>
        )}
      </button>
      {shown && (
        <button
          type="button"
          aria-label="Remove photo"
          onClick={() => onChange(current ? null : undefined)}
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1d1d1f]/70 text-white">
            <X size={16} aria-hidden />
          </span>
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Photo file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onChange(file)
        }}
      />
    </div>
  )
}
