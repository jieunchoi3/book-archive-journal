import { Plus } from 'lucide-react'
import { AsidePage } from './AsidePage'
import { BucketTab } from './BucketTab'
import { ListPage } from './ListPage'
import { ListsTab } from './ListsTab'
import { MemoriesTab } from './MemoriesTab'
import { MonthTab } from './MonthTab'
import { WishPageProvider, useWishPage } from './page'
import { WishesProvider, useWishes } from './useWishes'

const TABS = [
  { id: 'bucket', label: 'Bucket list' },
  { id: 'month', label: 'This month' },
  { id: 'lists', label: 'Lists' },
  { id: 'memories', label: 'Memories' },
] as const

export default function WishesView() {
  return (
    <WishesProvider>
      <WishPageProvider>
        <div className="mailbox-page min-h-screen px-5 pb-[calc(8rem+env(safe-area-inset-bottom,0px))] pt-6 sm:px-8 sm:pt-12">
          <div className="mx-auto max-w-[1040px]">
            <Content />
          </div>
        </div>
      </WishPageProvider>
    </WishesProvider>
  )
}

function Content() {
  const { loading, loadFailed, unsaved, reload, retry, lists } = useWishes()
  const { where, go, addTo } = useWishPage()
  const inside = where.tab === 'lists' && (where.id || where.aside)
  const again = 'px-1 py-2 text-[#0066cc]'

  return (
    <div className="mailbox-enter">
      {!inside && (
        <>
          <header className="mb-6 flex items-center justify-between gap-4">
            <h1 className="text-[34px] font-bold leading-tight tracking-[-0.022em] sm:text-[40px]">
              Wishes
            </h1>
            <button
              type="button"
              aria-label="New wish"
              onClick={() => addTo()}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white transition active:scale-95"
            >
              <Plus size={21} aria-hidden />
            </button>
          </header>
          <nav aria-label="Wishes sections" className="mb-7 flex gap-5 overflow-x-auto overflow-y-hidden border-b [scrollbar-width:none] sm:gap-7 border-[#d2d2d7]">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-current={where.tab === t.id ? 'page' : undefined}
                onClick={() => go({ tab: t.id })}
                className={`min-h-11 shrink-0 whitespace-nowrap border-b-2 text-[16px] font-medium sm:text-[17px] ${
                  where.tab === t.id ? 'border-[#1d1d1f]' : 'border-transparent text-[#6e6e73]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </>
      )}
      {unsaved && (
        <p role="alert" className="mb-5 text-[15px] text-[#6e6e73]">
          Your last change is not saved yet.
          <button type="button" onClick={() => void retry()} className={again}>
            Try again
          </button>
        </p>
      )}
      {loadFailed ? (
        <p role="alert" className="py-20 text-center text-[17px] text-[#6e6e73]">
          Could not load your wishes.
          <button type="button" onClick={() => void reload()} className={again}>
            Try again
          </button>
        </p>
      ) : loading ? (
        <p role="status" className="py-20 text-center text-[17px] text-[#6e6e73]">
          Loading…
        </p>
      ) : where.tab === 'bucket' ? (
        <BucketTab />
      ) : where.tab === 'month' ? (
        <MonthTab />
      ) : where.tab === 'memories' ? (
        <MemoriesTab />
      ) : where.aside ? (
        <AsidePage />
      ) : where.id && lists.length ? (
        <ListPage key={where.id} id={where.id} />
      ) : (
        <ListsTab />
      )}
    </div>
  )
}
