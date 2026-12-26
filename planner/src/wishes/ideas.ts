import { useState } from 'react'
import { addDays, todayKey } from '../types/compass'
import { useWishes, type Wish } from './useWishes'

const KEY = 'planner_wish_ideas'

function season(day: string) {
  const m = Number(day.slice(5, 7))
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'
}

/** Mixes well enough that neighbouring ids do not stay neighbours. */
function mix(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h ^= h >>> 15
  h = Math.imul(h, 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}

/** Three undated wishes from different lists. The same three all day, until shuffled. */
export function useIdeas() {
  const { lists, wishes, update } = useWishes()
  const today = todayKey()
  const [turn, setTurn] = useState(() => {
    try {
      const [day, n] = (localStorage.getItem(KEY) ?? '').split(' ')
      return day === today ? Number(n) || 0 : 0
    } catch {
      return 0
    }
  })
  const shuffle = () => {
    setTurn(turn + 1)
    try {
      localStorage.setItem(KEY, `${today} ${turn + 1}`)
    } catch {
      /* only a convenience */
    }
  }

  const now = season(today)
  const open = new Map<string, Wish[]>()
  for (const w of wishes) {
    if (w.doneAt || w.plan || (w.snoozedUntil && w.snoozedUntil > today)) continue
    if (w.seasons.length && !w.seasons.includes(now)) continue
    open.set(w.listId, [...(open.get(w.listId) ?? []), w])
  }
  const by = (id: string) => mix(`${today} ${turn} ${id}`)
  const ideas = lists
    .filter((l) => open.has(l.id))
    .sort((a, b) => by(a.id) - by(b.id))
    .slice(0, 3)
    .map((l) => open.get(l.id)!.reduce((a, b) => (by(b.id) < by(a.id) ? b : a)))

  return {
    ideas,
    shuffle,
    notNow: (w: Wish) => update(w.id, { snoozedUntil: addDays(today, 7) }),
  }
}
