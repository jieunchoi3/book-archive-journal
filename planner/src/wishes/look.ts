import type { Wish, WishList } from './useWishes'

const PASTELS = ['#E9E4FB', '#FBE3EC', '#DDEDFB', '#DCF1E6', '#FBF0CF', '#FCE5D8']

export function listColour(id: string): string {
  let h = 0
  for (const c of id) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0
  return PASTELS[Math.abs(h) % PASTELS.length]
}

/** The chosen cover, or else the newest photo from something done in the list. */
export function listCover(list: WishList, wishes: Wish[]): string | null {
  if (list.cover) return list.cover
  let best: Wish | null = null
  for (const w of wishes)
    if (w.listId === list.id && w.photo && (w.doneAt ?? '') > (best?.doneAt ?? '')) best = w
  return best?.photo ?? null
}
