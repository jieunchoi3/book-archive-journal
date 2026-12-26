import { Star } from 'lucide-react'
import { PlanSelect } from './PlanSelect'
import type { Plan } from './plan'

/** The bucket list switch, and when, side by side. */
export function BucketFields({
  bucket,
  locked,
  plan,
  onBucket,
  onPlan,
}: {
  bucket: boolean
  /** Without a category it can only be on the bucket list. */
  locked: boolean
  plan: Plan
  onBucket: (on: boolean) => void
  onPlan: (plan: Plan) => void
}) {
  const on = bucket || locked
  return (
    <div className="divide-y divide-[#e8e8ed] text-[16px]">
      <div className="flex min-h-14 items-center justify-between gap-4">
        <span className="flex items-center gap-2.5">
          <Star size={18} className={on ? 'fill-[#1d1d1f]' : 'text-[#86868b]'} aria-hidden />
          Bucket list
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Bucket list"
          disabled={locked}
          onClick={() => onBucket(!bucket)}
          className="flex h-11 items-center disabled:opacity-50"
        >
          <span
            className={`flex h-[31px] w-[51px] rounded-full p-[2px] transition-colors ${
              on ? 'bg-[#1d1d1f]' : 'bg-[#d2d2d7]'
            }`}
          >
            <span
              className={`h-[27px] w-[27px] rounded-full bg-white transition-transform ${
                on ? 'translate-x-5' : ''
              }`}
            />
          </span>
        </button>
      </div>
      <div className="flex min-h-14 items-center justify-between gap-4">
        When
        <PlanSelect label="When" value={plan} onChange={onPlan} />
      </div>
    </div>
  )
}
