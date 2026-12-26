import { isDiaryEntryEmpty } from '../types/diary'
import { loadAllDiaryEntriesLocal } from './diaryStorage'
import { normalizeDateKey, upsertDiaryV2Entry } from './diaryV2Cloud'
import { supabase } from './supabase'

const DONE_KEY = 'planner:oldDiaryRescued'

/**
 * The old Diary tab kept a copy of its notes in the browser, and some never reached the cloud.
 * Once per browser, bring over notes that exist only here. Nothing local is deleted.
 * A note is skipped when the merged diary already covers it: same id, same text that day,
 * or (for a photo without text) any note that day, since old photo notes were re-issued new ids.
 */
export async function rescueOldLocalDiary(userId: string): Promise<number> {
  const doneKey = `${DONE_KEY}:${userId}`
  try {
    if (localStorage.getItem(doneKey)) return 0
  } catch {
    return 0
  }

  const local = await loadAllDiaryEntriesLocal(userId)
  let moved = 0
  if (local.length) {
    const [v1, v2] = await Promise.all([
      supabase.from('diary_entries').select('entry_id').eq('user_id', userId),
      supabase
        .from('diary_v2_entries')
        .select('entry_id, date_key, title, body')
        .eq('user_id', userId),
    ])
    if (v1.error) throw v1.error
    if (v2.error) throw v2.error

    const known = new Set([...v1.data, ...v2.data].map((r) => String(r.entry_id)))
    const text = (title: unknown, body: unknown) =>
      `${String(title ?? '').trim()}\n${String(body ?? '').trim()}`.trim()
    const days = new Map<string, Set<string>>()
    const remember = (day: string, value: string) =>
      days.set(day, (days.get(day) ?? new Set()).add(value))
    for (const r of v2.data) remember(normalizeDateKey(r.date_key), text(r.title, r.body))

    for (const raw of local) {
      const entry = {
        ...raw,
        layers: raw.layers.filter((l) => l.src.startsWith('data:')),
        bodyImages: (raw.bodyImages ?? []).filter((i) => i.src.startsWith('data:')),
        coverDataUrl: raw.coverDataUrl ?? raw.thumbDataUrl ?? null,
      }
      if (known.has(entry.id) || isDiaryEntryEmpty(entry)) continue
      const words = text(entry.title, entry.body)
      const day = days.get(entry.dateKey)
      if (words ? day?.has(words) : day) continue
      await upsertDiaryV2Entry(userId, entry)
      remember(entry.dateKey, words)
      moved += 1
    }
  }
  // Only reached when every note was handled, so a failed run is tried again next time.
  localStorage.setItem(doneKey, new Date().toISOString())
  return moved
}
