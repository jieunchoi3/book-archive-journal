import { useId, useState } from 'react'
import { X } from 'lucide-react'

const NEW = '\u0000new'

export const splitList = (value: string) =>
  value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)

/** Dropdown that adds one choice at a time; the value stays a comma-separated list. */
export function PickMany({
  label,
  value,
  used,
  more = [],
  moreLabel,
  addLabel,
  onChange,
}: {
  label: string
  value: string
  /** Offered first: what other people already have. */
  used: string[]
  more?: string[]
  moreLabel?: string
  addLabel: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const chosen = splitList(value)
  const has = (list: string[], v: string) => list.some((x) => x.toLowerCase() === v.toLowerCase())
  const usedLeft = used.filter((v) => !has(chosen, v))
  const moreLeft = more.filter((v) => !has(chosen, v) && !has(used, v))

  const add = (text: string) => {
    const next = [...chosen]
    for (const v of splitList(text)) if (!has(next, v)) next.push(v)
    onChange(next.join(', '))
  }
  const finish = () => {
    add(draft)
    setDraft('')
    setTyping(false)
  }

  return (
    <div>
      <label htmlFor={id} className="block text-[14px] text-[#6e6e73]">
        {label}
      </label>
      {chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {chosen.map((v) => (
            <li key={v} className="flex max-w-full items-center rounded-full bg-[#f0f0f3] pl-3.5 text-[15px]">
              <span className="truncate">{v}</span>
              <button
                type="button"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(chosen.filter((c) => c !== v).join(', '))}
                className="flex h-9 w-9 shrink-0 items-center justify-center text-[#6e6e73]"
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {typing ? (
        <input
          id={id}
          autoFocus
          value={draft}
          placeholder="Type it, then press Enter"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={finish}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              finish()
            }
          }}
          className="mt-2 min-h-[46px] w-full rounded-[14px] border border-[#d2d2d7] px-3.5 text-[16px] outline-none placeholder:text-[#86868b] focus:border-[#0071e3]"
        />
      ) : (
        <select
          id={id}
          value=""
          onChange={(e) => (e.target.value === NEW ? setTyping(true) : add(e.target.value))}
          className="mt-2 min-h-[46px] w-full rounded-[14px] border border-[#d2d2d7] bg-white px-3.5 text-[16px] outline-none focus:border-[#0071e3]"
        >
          <option value="">{chosen.length ? 'Add another' : addLabel}</option>
          <option value={NEW}>Type a new one…</option>
          {moreLabel ? (
            <>
              {usedLeft.length > 0 && (
                <optgroup label="Used before">
                  {usedLeft.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </optgroup>
              )}
              <optgroup label={moreLabel}>
                {moreLeft.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </optgroup>
            </>
          ) : (
            [...usedLeft, ...moreLeft]
              .sort((a, b) => a.localeCompare(b, 'ko'))
              .map((v) => <option key={v}>{v}</option>)
          )}
        </select>
      )}
    </div>
  )
}
