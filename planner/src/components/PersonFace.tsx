import { useState } from 'react'
import { kindOf, type Person } from '../hooks/usePeople'

export function shortName(name: string): string {
  return name.replace(/\s*\(.*\)\s*$/, '').trim() || name
}

export function initials(name: string): string {
  const clean = shortName(name)
  if (/^[가-힣]/.test(clean)) {
    const word = clean.split(/\s/)[0].replace(/님$/, '')
    // 최지은 → 지은: the given name is easier to tell apart than the family name.
    return word.length === 3 ? word.slice(1) : word.slice(0, 2)
  }
  return clean
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

/** Their photo with a thin ring in the colour of the tie, or their initials on that colour. */
export function PersonFace({
  person,
  photo,
  size,
  className = '',
}: {
  person: Pick<Person, 'name' | 'kind'>
  photo?: string
  size: number
  className?: string
}) {
  const [broken, setBroken] = useState<string | null>(null)
  const color = kindOf(person.kind).color
  const style = { width: size, height: size }
  if (photo && photo !== broken)
    return (
      <img
        src={photo}
        alt=""
        draggable={false}
        onError={() => setBroken(photo)}
        className={`shrink-0 rounded-full border-2 bg-white object-cover p-[1.5px] ${className}`}
        style={{ ...style, borderColor: color }}
      />
    )
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-medium text-white ${className}`}
      style={{ ...style, fontSize: Math.max(11, size * 0.36), backgroundColor: color }}
    >
      {initials(person.name)}
    </span>
  )
}
