import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AddSheet } from './AddSheet'
import { WishSheet } from './WishSheet'
import { useWishes, type Wish } from './useWishes'

export interface Where {
  tab: 'bucket' | 'month' | 'lists' | 'memories'
  /** An open list. */
  id?: string
  /** What has been set aside. */
  aside?: boolean
}

interface Page {
  where: Where
  go: (where: Where) => void
  open: (id: string) => void
  addTo: (listId?: string) => void
  /** Ticks something off at once; the message that follows can undo it or add a photo. */
  finish: (wish: Wish) => void
  say: (text: string, action?: Action) => void
}
interface Action {
  label: string
  run: () => void
}

const Context = createContext<Page | null>(null)
export function useWishPage(): Page {
  const page = useContext(Context)
  if (!page) throw new Error('useWishPage must be used within WishPageProvider')
  return page
}

export function WishPageProvider({ children }: { children: ReactNode }) {
  const { wishes, asideWishes, update } = useWishes()
  const [where, setWhere] = useState<Where>({ tab: 'bucket' })
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ listId?: string } | null>(null)
  const [message, setMessage] = useState<{ text: string; actions: Action[] } | null>(null)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const page = useMemo((): Page => {
    const show = (text: string, actions: Action[]) => {
      window.clearTimeout(timer.current)
      setMessage({ text, actions })
      timer.current = window.setTimeout(() => setMessage(null), 7000)
    }
    return {
      where,
      go: (next) => {
        setWhere(next)
        window.scrollTo(0, 0)
      },
      open: setOpenId,
      addTo: (listId) => setAdding({ listId }),
      say: (text, action) => show(text, action ? [action] : []),
      finish: (wish) => {
        update(wish.id, { doneAt: new Date().toISOString() })
        show(`Done: ${wish.title}`, [
          { label: 'Add photo', run: () => setOpenId(wish.id) },
          { label: 'Undo', run: () => update(wish.id, { doneAt: null }) },
        ])
      },
    }
  }, [update, where])

  const wish = openId ? [...wishes, ...asideWishes].find((w) => w.id === openId) : undefined

  return (
    <Context.Provider value={page}>
      {children}
      {wish && <WishSheet key={wish.id} wish={wish} onClose={() => setOpenId(null)} />}
      {adding && <AddSheet listId={adding.listId} onClose={() => setAdding(null)} />}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-50 flex justify-center"
      >
        {message && (
          <div className="pointer-events-auto flex max-w-[520px] items-center gap-1 rounded-[18px] bg-[#1d1d1f] py-1 pl-5 pr-2 text-[15px] text-white">
            <span className="line-clamp-2 min-w-0 py-2">{message.text}</span>
            {message.actions.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => {
                  setMessage(null)
                  a.run()
                }}
                className="min-h-11 shrink-0 px-3 font-medium text-[#8ec5ff]"
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </Context.Provider>
  )
}
