import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { OUTSIDE, ZONES, type Person } from '../hooks/usePeople'
import { PersonFace, shortName } from './PersonFace'

/** Share of the room's half-width: where each ring ends, and where its people stand. */
const EDGE = [0.46, 0.73, 1]
const STAND = [0.32, 0.59, 0.85]

export interface Placed {
  person: Person
  zone: number
}

export function PeopleRoom({
  placed,
  photos,
  selectedId,
  locked,
  onSelect,
  onDrop,
  onAddTo,
}: {
  placed: Placed[]
  photos: Record<string, string>
  selectedId: string | null
  /** The past can be looked at, not dragged around. */
  locked: boolean
  onSelect: (id: string | null) => void
  onDrop: (id: string, zone: number, angle: number) => void
  /** Tapping a ring, or its name, asks who to bring there. */
  onAddTo: (zone: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [half, setHalf] = useState(300)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(([e]) => setHalf(e.contentRect.width / 2))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left - half, y: e.clientY - r.top - half }
  }
  const zoneAt = (x: number, y: number) => {
    const d = Math.hypot(x, y) / half
    const i = EDGE.findIndex((edge) => d <= edge)
    return i === -1 ? OUTSIDE : i
  }
  const over = drag?.moved ? zoneAt(drag.x, drag.y) : null

  return (
    <div
      ref={box}
      className={`relative mx-auto aspect-square w-full max-w-[620px] select-none ${
        locked || selectedId ? '' : 'cursor-pointer'
      }`}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return
        const r = e.currentTarget.getBoundingClientRect()
        const zone = zoneAt(e.clientX - r.left - half, e.clientY - r.top - half)
        if (selectedId || locked || zone === OUTSIDE) onSelect(null)
        else onAddTo(zone)
      }}
    >
      {[2, 1, 0].map((z) => (
        <div
          key={z}
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-200"
          style={{
            width: `${EDGE[z] * 100}%`,
            height: `${EDGE[z] * 100}%`,
            backgroundColor: over === z ? '#E3EDFB' : ['#FFFFFF', '#FAFAFC', '#F0F0F3'][z],
          }}
        />
      ))}
      {[0, 1, 2].map((z) => (
        <button
          key={z}
          type="button"
          disabled={locked}
          aria-label={`Add people to ${ZONES[z]}`}
          onClick={() => onAddTo(z)}
          className="absolute left-1/2 z-10 flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center"
          style={{ top: `${50 - EDGE[z] * 50}%` }}
        >
          <span className="flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[13px] text-[#1d1d1f] shadow-[0_0_0_1px_#e0e0e5]">
            {ZONES[z]}
            {!locked && <Plus size={13} className="text-[#0066cc]" aria-hidden />}
          </span>
        </button>
      ))}
      <span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#1d1d1f] text-[12px] font-medium text-white sm:h-10 sm:w-10"
      >
        Me
      </span>

      {[0, 1, 2].flatMap((z) => {
        const ring = placed
          .filter((p) => p.zone === z)
          .sort((a, b) => a.person.angle - b.person.angle || a.person.id.localeCompare(b.person.id))
        const radius = STAND[z] * half
        const step = (Math.PI * 2) / Math.max(ring.length, 1)
        // Share the ring out evenly, turned to stay as near as possible to where people were put.
        const turn = Math.atan2(
          ring.reduce((s, p, i) => s + Math.sin(p.person.angle - i * step), 0),
          ring.reduce((s, p, i) => s + Math.cos(p.person.angle - i * step), 0),
        )
        const size = Math.max(24, Math.min(56, Math.max(34, half * 0.17), radius * step - 14))
        return ring.map(({ person }, i) => {
          const held = drag?.id === person.id && drag.moved
          const angle = turn + i * step
          const x = held ? drag.x : Math.cos(angle) * radius
          const y = held ? drag.y : Math.sin(angle) * radius
          const selected = person.id === selectedId
          return (
            <button
              key={person.id}
              type="button"
              aria-label={`${person.name}, ${ZONES[z]}`}
              aria-pressed={selected}
              onClick={(e) => {
                // Pointer taps are handled on release; this is the keyboard.
                if (e.detail === 0) onSelect(person.id)
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                setDrag({ id: person.id, ...at(e), moved: false })
              }}
              onPointerMove={(e) => {
                if (drag?.id !== person.id || locked) return
                const p = at(e)
                const moved = drag.moved || Math.hypot(p.x - drag.x, p.y - drag.y) > 6
                if (moved) setDrag({ id: person.id, ...p, moved })
              }}
              onPointerUp={(e) => {
                if (drag?.id !== person.id) return
                const p = at(e)
                if (drag.moved) onDrop(person.id, zoneAt(p.x, p.y), Math.atan2(p.y, p.x))
                onSelect(person.id)
                setDrag(null)
              }}
              onPointerCancel={() => setDrag(null)}
              className={`absolute left-1/2 top-1/2 flex touch-none flex-col items-center ${
                held ? 'z-20 cursor-grabbing' : 'transition-transform duration-500 ease-out'
              } ${locked ? '' : 'cursor-grab'} motion-reduce:transition-none`}
              style={{
                width: Math.max(size + 20, 52),
                marginLeft: -Math.max(size + 20, 52) / 2,
                marginTop: -size / 2,
                transform: `translate(${x}px, ${y}px)`,
              }}
            >
              <PersonFace
                person={person}
                photo={photos[person.id]}
                size={size}
                className={selected ? 'ring-2 ring-[#1d1d1f] ring-offset-2' : ''}
              />
              <span className="mt-1 max-w-full truncate text-[12px] leading-tight text-[#1d1d1f]">
                {shortName(person.name)}
              </span>
            </button>
          )
        })
      })}
    </div>
  )
}
