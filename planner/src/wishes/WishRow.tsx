import { Check, Star } from 'lucide-react'
import { PlanSelect } from './PlanSelect'
import { useWishPage } from './page'
import { BUCKET, useWishes, type Wish } from './useWishes'

export function WishRow({
  wish,
  detail,
  star = true,
}: {
  wish: Wish
  detail?: string
  /** Off where everything is on the bucket list anyway. */
  star?: boolean
}) {
  const { update } = useWishes()
  const { open, finish, say } = useWishPage()
  const done = Boolean(wish.doneAt)
  const picture = wish.photo ?? wish.picture
  const sub = detail || wish.note

  return (
    <li className="flex items-center gap-1 pl-3 pr-3 sm:pl-4">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`Done: ${wish.title}`}
        onClick={() => (done ? open(wish.id) : finish(wish))}
        className="group flex h-12 w-11 shrink-0 items-center justify-center"
      >
        <span
          className={`flex h-[25px] w-[25px] items-center justify-center rounded-full border-[1.8px] transition ${
            done
              ? 'border-[#1d1d1f] bg-[#1d1d1f] text-white'
              : 'border-[#b0b0b5] text-transparent group-hover:border-[#1d1d1f] group-hover:text-[#1d1d1f]'
          }`}
        >
          <Check size={14} strokeWidth={3} aria-hidden />
        </span>
      </button>
      <button
        type="button"
        onClick={() => open(wish.id)}
        className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className={`block text-[17px] leading-snug ${done ? 'text-[#6e6e73]' : ''}`}>
            {wish.title}
          </span>
          {sub && <span className="mt-0.5 line-clamp-1 text-[14px] text-[#6e6e73]">{sub}</span>}
        </span>
        {picture && (
          <img
            src={picture}
            alt=""
            loading="lazy"
            className="h-11 w-11 shrink-0 rounded-[11px] bg-[#f5f5f7] object-cover"
          />
        )}
      </button>
      {!done && star && (
        <button
          type="button"
          aria-pressed={wish.bucket}
          aria-label={`Bucket list: ${wish.title}`}
          title={wish.bucket ? 'On your bucket list' : 'Add to bucket list'}
          disabled={wish.listId === BUCKET}
          onClick={() => {
            update(wish.id, { bucket: !wish.bucket })
            if (!wish.bucket) say('On your bucket list. You can choose a year next to it.')
          }}
          className="flex h-11 w-10 shrink-0 items-center justify-center"
        >
          <Star
            size={19}
            aria-hidden
            className={wish.bucket ? 'fill-[#1d1d1f] text-[#1d1d1f]' : 'text-[#86868b]'}
          />
        </button>
      )}
      {!done && (
        <PlanSelect
          quiet
          label={`When: ${wish.title}`}
          value={wish.plan}
          onChange={(plan) => update(wish.id, { plan })}
        />
      )}
    </li>
  )
}
