import { useEffect, useRef, useState } from 'react'
import { Crown, X } from 'lucide-react'
import { tasteCategoryMeta, type TasteCategory, type TasteSticker } from '../types/taste'
import { TastePicture } from './TastePicture'

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

interface Bracket {
  round: TasteSticker[]
  index: number
  through: TasteSticker[]
}

const start = (items: TasteSticker[]): Bracket => ({ round: shuffle(items), index: 0, through: [] })

function advance(b: Bracket, winner: TasteSticker): Bracket {
  const through = [...b.through, winner]
  const index = b.index + 2
  if (index < b.round.length - 1) return { ...b, index, through }
  // An odd one out goes straight to the next round, and plays first there.
  const bye = index === b.round.length - 1 ? [b.round[index]!] : []
  return { round: [...bye, ...through], index: 0, through: [] }
}

function roundName(size: number): string {
  if (size === 2) return '결승'
  if (size <= 4) return '준결승'
  return `${size}강`
}

/** 왕중왕전: two at a time until one is left. */
export function TasteTournament({
  title,
  items,
  categories,
  onWinner,
  onClose,
}: {
  title: string
  items: TasteSticker[]
  categories: TasteCategory[]
  onWinner: (winner: TasteSticker) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [bracket, setBracket] = useState(() => start(items))
  const champion = bracket.round.length === 1 ? bracket.round[0]! : null
  const pair = champion ? [] : [bracket.round[bracket.index]!, bracket.round[bracket.index + 1]!]

  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])

  const choose = (s: TasteSticker) => {
    const next = advance(bracket, s)
    setBracket(next)
    if (next.round.length === 1) onWinner(next.round[0]!)
  }

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (champion) return
        if (e.key === 'ArrowLeft') choose(pair[0]!)
        if (e.key === 'ArrowRight') choose(pair[1]!)
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#2b1508] p-0 text-[#fffac0]"
    >
      <div className="mx-auto flex h-full max-w-[1000px] flex-col px-4 pb-6 pt-4 sm:px-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="taste-month-title text-[26px] leading-tight sm:text-[34px]">{title}</p>
            {!champion && (
              <p className="mt-1 text-[15px] tabular-nums text-[#fffac0]/75">
                {roundName(bracket.round.length)}, {bracket.index / 2 + 1} /{' '}
                {Math.floor(bracket.round.length / 2)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
          >
            <X size={22} />
          </button>
        </div>

        {champion ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
            <Crown size={40} fill="currentColor" aria-hidden />
            <div className="mt-4 aspect-square w-[min(72vw,44dvh)] overflow-hidden rounded-[24px]">
              <TastePicture
                sticker={champion}
                category={tasteCategoryMeta(categories, champion.categoryId)}
              />
            </div>
            <p role="status" className="mt-5 text-[26px] font-semibold leading-tight">
              {champion.title}
            </p>
            {champion.note && (
              <p className="mt-2 line-clamp-3 max-w-[32rem] text-[16px] text-[#fffac0]/75">
                {champion.note}
              </p>
            )}
            <div className="mt-7 flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-full bg-[#fffac0] px-7 text-[16px] font-semibold text-[#3a2010]"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => setBracket(start(items))}
                className="min-h-11 rounded-full px-5 text-[16px] ring-1 ring-inset ring-[#fffac0]/40"
              >
                Play again
              </button>
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-2 items-center gap-3 sm:gap-6">
            {pair.map((s) => (
              <button
                key={`${bracket.round.length}-${s.id}`}
                type="button"
                onClick={() => choose(s)}
                className="mailbox-enter group block text-left outline-none"
              >
                <span className="block aspect-[3/4] max-h-[62dvh] w-full overflow-hidden rounded-[20px] ring-[#fffac0] ring-offset-4 ring-offset-[#2b1508] transition group-hover:ring-2 group-focus-visible:ring-2 group-active:scale-[0.98]">
                  <TastePicture
                    sticker={s}
                    category={tasteCategoryMeta(categories, s.categoryId)}
                  />
                </span>
                <span className="mt-4 line-clamp-2 min-h-[2.6em] text-[17px] font-semibold leading-[1.3] sm:text-[21px]">
                  {s.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </dialog>
  )
}
