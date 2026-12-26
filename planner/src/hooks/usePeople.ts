import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { todayKey } from '../types/compass'
import { useAuth } from './useAuth'

export const ZONES = ['Close', 'In the room', 'Doorway', 'Outside'] as const
export const OUTSIDE = 3

export const KINDS = [
  { id: 'friend', label: 'Friend', color: '#6E66BF' },
  { id: 'family', label: 'Family', color: '#B8637A' },
  { id: 'work', label: 'Work', color: '#3F7F73' },
  { id: 'weak', label: 'Weak tie', color: '#77777D' },
] as const
export type PersonKind = (typeof KINDS)[number]['id']
export const kindOf = (id: PersonKind) => KINDS.find((k) => k.id === id) ?? KINDS[3]

export interface Person {
  id: string
  name: string
  kind: PersonKind
  contact: string
  howMet: string
  field: string
  place: string
  canHelp: string
  note: string
  /** Where on the ring they stand, in radians. */
  angle: number
  createdAt: string
}
export type PersonDraft = Omit<Person, 'id' | 'angle' | 'createdAt'>

export interface Move {
  personId: string
  movedOn: string
  zone: number
}

type PersonRow = {
  id: string
  name: string
  kind: PersonKind
  contact: string
  how_met: string
  field: string
  place: string
  can_help: string
  note: string
  angle: number
  created_at: string
}
type MoveRow = { person_id: string; moved_on: string; zone: number }

export function usePeople() {
  const { user } = useAuth()
  const userId = user.id
  const [people, setPeople] = useState<Person[]>([])
  const [moves, setMoves] = useState<Move[]>([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const peopleRef = useRef(people)
  const writes = useRef<(() => PromiseLike<{ error: unknown }>)[]>([])
  const writing = useRef(false)

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) return
    setLoading(true)
    const [p, m] = await Promise.all([
      supabase.from('people').select('*').eq('user_id', userId).limit(5000),
      supabase.from('people_moves').select('*').eq('user_id', userId).limit(50000),
    ])
    setLoading(false)
    if (p.error || m.error) {
      console.error('[people] load failed', p.error ?? m.error)
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    peopleRef.current = (p.data as PersonRow[]).map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind,
      contact: r.contact,
      howMet: r.how_met,
      field: r.field,
      place: r.place,
      canHelp: r.can_help,
      note: r.note,
      angle: r.angle,
      createdAt: r.created_at,
    }))
    setPeople(peopleRef.current)
    setMoves(
      (m.data as MoveRow[]).map((r) => ({
        personId: r.person_id,
        movedOn: r.moved_on,
        zone: r.zone,
      })),
    )
  }, [userId])

  useEffect(() => {
    void load()
  }, [load])

  /** Runs the waiting writes in order; a failed one stays first in line for "Try again". */
  const sync = useCallback(async () => {
    if (writing.current) return
    writing.current = true
    try {
      while (writes.current.length) {
        const { error: e } = await writes.current[0]()
        if (e) throw e
        writes.current.shift()
      }
      setError(null)
    } catch (e) {
      console.error('[people] save failed', e)
      setError('Your last change is not saved yet.')
    } finally {
      writing.current = false
    }
  }, [])

  const queue = useCallback(
    (write: () => PromiseLike<{ error: unknown }>) => {
      if (!isSupabaseConfigured) return
      writes.current.push(write)
      void sync()
    },
    [sync],
  )

  const savePerson = useCallback(
    (person: Person) => {
      const rest = peopleRef.current.filter((p) => p.id !== person.id)
      peopleRef.current = [...rest, person]
      setPeople(peopleRef.current)
      queue(() =>
        supabase.from('people').upsert(
          {
            user_id: userId,
            id: person.id,
            name: person.name,
            kind: person.kind,
            contact: person.contact,
            how_met: person.howMet,
            field: person.field,
            place: person.place,
            can_help: person.canHelp,
            note: person.note,
            angle: person.angle,
            created_at: person.createdAt,
          },
          { onConflict: 'user_id,id' },
        ),
      )
    },
    [queue, userId],
  )

  /** Adds to the history. A second move on the same day replaces the first. */
  const move = useCallback(
    (personId: string, zone: number, movedOn = todayKey()) => {
      setMoves((prev) => [
        ...prev.filter((m) => m.personId !== personId || m.movedOn !== movedOn),
        { personId, movedOn, zone },
      ])
      queue(() =>
        supabase
          .from('people_moves')
          .upsert(
            { user_id: userId, person_id: personId, moved_on: movedOn, zone },
            { onConflict: 'user_id,person_id,moved_on' },
          ),
      )
    },
    [queue, userId],
  )

  const removeMove = useCallback(
    (personId: string, movedOn: string) => {
      setMoves((prev) => prev.filter((m) => m.personId !== personId || m.movedOn !== movedOn))
      queue(() =>
        supabase
          .from('people_moves')
          .delete()
          .match({ user_id: userId, person_id: personId, moved_on: movedOn }),
      )
    },
    [queue, userId],
  )

  const add = useCallback(
    (draft: PersonDraft, zone: number): string => {
      const id = crypto.randomUUID()
      savePerson({
        ...draft,
        id,
        angle: Math.random() * Math.PI * 2,
        createdAt: new Date().toISOString(),
      })
      move(id, zone)
      return id
    },
    [move, savePerson],
  )

  const update = useCallback(
    (id: string, patch: Partial<Person>) => {
      const person = peopleRef.current.find((p) => p.id === id)
      if (person) savePerson({ ...person, ...patch })
    },
    [savePerson],
  )

  const remove = useCallback(
    (id: string) => {
      peopleRef.current = peopleRef.current.filter((p) => p.id !== id)
      setPeople(peopleRef.current)
      setMoves((prev) => prev.filter((m) => m.personId !== id))
      queue(() => supabase.from('people').delete().match({ user_id: userId, id }))
    },
    [queue, userId],
  )

  const history = useMemo(() => {
    const out = new Map<string, Move[]>()
    for (const m of [...moves].sort((a, b) => a.movedOn.localeCompare(b.movedOn)))
      out.set(m.personId, [...(out.get(m.personId) ?? []), m])
    return out
  }, [moves])

  /** Zone on a day, or null when you had not met yet. */
  const zoneOn = useCallback(
    (personId: string, day: string): number | null => {
      let zone: number | null = null
      for (const m of history.get(personId) ?? []) {
        if (m.movedOn > day) break
        zone = m.zone
      }
      return zone
    },
    [history],
  )

  return {
    people,
    history,
    loading,
    loadFailed,
    error,
    reload: load,
    retry: sync,
    zoneOn,
    add,
    update,
    move,
    removeMove,
    remove,
  }
}

export type PeopleActions = ReturnType<typeof usePeople>
