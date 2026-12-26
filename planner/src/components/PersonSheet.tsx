import { useRef, useState } from 'react'
import { Camera, X } from 'lucide-react'
import {
  KINDS,
  OUTSIDE,
  ZONES,
  type Move,
  type PeopleActions,
  type Person,
  type PersonDraft,
} from '../hooks/usePeople'
import { todayKey } from '../types/compass'
import { squarePhoto } from '../lib/squarePhoto'
import { MonthPicker, monthName } from './MonthPicker'
import { PersonFace } from './PersonFace'
import { ConfirmDialog, Sheet, primaryButton } from './mailboxUi'

const input =
  'mt-1.5 w-full rounded-[14px] border border-[#d2d2d7] bg-white px-3.5 py-2.5 text-[16px] text-[#1d1d1f] outline-none focus:border-[#0071e3]'

const EMPTY: PersonDraft = {
  name: '',
  kind: 'weak',
  contact: '',
  howMet: '',
  field: '',
  place: '',
  canHelp: '',
  note: '',
  metOn: todayKey().slice(0, 7),
}

export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { id: T; label: string; color?: string }[]
  value: T | null
  onChange: (id: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`flex min-h-10 items-center gap-2 rounded-full px-4 text-[15px] transition-colors ${
            o.id === value ? 'bg-[#1d1d1f] text-white' : 'bg-[#f0f0f3] text-[#1d1d1f]'
          }`}
        >
          {o.color && (
            <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: o.color }} />
          )}
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const zoneOptions = ZONES.map((label, id) => ({ id, label }))

export function PersonSheet({
  person,
  history,
  actions,
  onClose,
}: {
  /** Missing when adding someone new. */
  person?: Person
  history: Move[]
  actions: PeopleActions
  onClose: (addedId?: string) => void
}) {
  const [draft, setDraft] = useState<PersonDraft>(person ?? EMPTY)
  const [zone, setZone] = useState(OUTSIDE)
  const [nameMissing, setNameMissing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [met, setMet] = useState(() => (person ? person.metOn : EMPTY.metOn).split('-'))
  const [metMissing, setMetMissing] = useState(false)
  const [past, setPast] = useState(['', ''])
  /** undefined: unchanged; null: taken away. */
  const [photo, setPhoto] = useState<string | null | undefined>(undefined)
  const [photoError, setPhotoError] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const [pastZone, setPastZone] = useState(1)
  const set = (patch: Partial<PersonDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const save = () => {
    const name = draft.name.trim()
    if (!name) {
      setNameMissing(true)
      document.getElementById('person-name')?.focus()
      return
    }
    const [y = '', m = ''] = met
    if (Boolean(y) !== Boolean(m)) {
      setMetMissing(true)
      return
    }
    const next = { ...draft, name, metOn: y && m ? `${y}-${m}` : '' }
    const id = person ? person.id : actions.add(next, zone)
    // Only what this form edits: the photo and the place in the room are kept elsewhere.
    if (person) {
      const { kind, contact, howMet, field, place, canHelp, note, metOn } = next
      actions.update(id, { name, kind, contact, howMet, field, place, canHelp, note, metOn })
    }
    if (photo !== undefined) actions.setPhoto(id, photo)
    onClose(person ? undefined : id)
  }

  const text = (key: keyof PersonDraft, label: string, hint = '') => (
    <label className="block text-[14px] text-[#6e6e73]">
      {label}
      <input
        value={draft[key]}
        placeholder={hint}
        onChange={(e) => set({ [key]: e.target.value })}
        className={`${input} placeholder:text-[#86868b]`}
      />
    </label>
  )

  const shownPhoto =
    photo === undefined ? (person ? actions.photos[person.id] : undefined) : (photo ?? undefined)

  if (deleting && person)
    return (
      <ConfirmDialog
        title={`Delete ${person.name}?`}
        message="Their details and history go too. This can’t be undone."
        action="Delete"
        onCancel={() => setDeleting(false)}
        onConfirm={() => {
          actions.remove(person.id)
          onClose()
        }}
      />
    )

  return (
    <Sheet label={person ? person.name : 'Add someone'} onClose={() => onClose()}>
      <div className="flex max-h-[88dvh] flex-col">
        <header className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 className="text-[22px] font-semibold tracking-[-0.015em]">
            {person ? 'Details' : 'Add someone'}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => onClose()}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-[#6e6e73]"
          >
            <X size={20} aria-hidden />
          </button>
        </header>

        <div className="space-y-5 overflow-y-auto px-6 pb-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              aria-label={shownPhoto ? 'Change photo' : 'Add photo'}
              onClick={() => file.current?.click()}
              className="relative rounded-full"
            >
              {shownPhoto || draft.name.trim() ? (
                <PersonFace person={draft} photo={shownPhoto} size={84} />
              ) : (
                <span className="block h-[84px] w-[84px] rounded-full bg-[#f0f0f3]" />
              )}
              <span className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#1d1d1f] text-white ring-2 ring-white">
                <Camera size={15} aria-hidden />
              </span>
            </button>
            <div className="text-[15px]">
              <button
                type="button"
                onClick={() => file.current?.click()}
                className="block min-h-10 text-[#0066cc]"
              >
                {shownPhoto ? 'Change photo' : 'Add photo'}
              </button>
              {shownPhoto && (
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  className="block min-h-10 text-[#6e6e73]"
                >
                  Remove photo
                </button>
              )}
              {photoError && (
                <p role="alert" className="text-[#d70015]">
                  Couldn’t read that photo. Try another one.
                </p>
              )}
            </div>
            <input
              ref={file}
              type="file"
              accept="image/*"
              aria-label="Photo file"
              className="hidden"
              onChange={(e) => {
                const chosen = e.target.files?.[0]
                e.target.value = ''
                if (!chosen) return
                setPhotoError(false)
                squarePhoto(chosen).then(setPhoto, () => setPhotoError(true))
              }}
            />
          </div>
          <div>
            <label className="block text-[14px] text-[#6e6e73]">
              Name
              <input
                id="person-name"
                value={draft.name}
                aria-invalid={nameMissing}
                aria-describedby={nameMissing ? 'person-name-error' : undefined}
                onChange={(e) => {
                  set({ name: e.target.value })
                  setNameMissing(false)
                }}
                className={input}
              />
            </label>
            {nameMissing && (
              <p id="person-name-error" role="alert" className="mt-1.5 text-[14px] text-[#d70015]">
                이름을 입력해줘
              </p>
            )}
          </div>
          <Choices
            label="Kind of tie"
            options={KINDS.map((k) => ({ ...k }))}
            value={draft.kind}
            onChange={(kind) => set({ kind })}
          />
          {!person && (
            <div>
              <p className="mb-2 text-[14px] text-[#6e6e73]">Where are they now?</p>
              <Choices label="Distance" options={zoneOptions} value={zone} onChange={setZone} />
            </div>
          )}
          <div>
            <MonthPicker
              label="When you met"
              year={met[0] ?? ''}
              month={met[1] ?? ''}
              onChange={(y, m) => {
                setMet([y, m])
                setMetMissing(false)
              }}
            />
            {metMissing && (
              <p role="alert" className="mt-1.5 text-[14px] text-[#d70015]">
                연도랑 월을 둘 다 골라줘
              </p>
            )}
          </div>
          {text('canHelp', 'What could they help with, or you help them with?')}
          <div className="grid gap-4 sm:grid-cols-2">
            {text('contact', 'Contact', 'Instagram, KakaoTalk, email')}
            {text('howMet', 'How you met')}
            {text('field', 'Field')}
            {text('place', 'Place')}
          </div>
          <label className="block text-[14px] text-[#6e6e73]">
            Note
            <textarea
              rows={4}
              value={draft.note}
              onChange={(e) => set({ note: e.target.value })}
              className={`${input} resize-y leading-relaxed`}
            />
          </label>

          {person && (
            <section>
              <h3 className="text-[17px] font-semibold">History</h3>
              <ol className="mt-2 divide-y divide-[#e8e8ed]">
                {[...history].reverse().map((m) => (
                  <li key={m.movedOn} className="flex items-center gap-3 text-[15px]">
                    <span className="flex-1 py-2.5">{ZONES[m.zone]}</span>
                    <span className="tabular-nums text-[#6e6e73]">{monthName(m.movedOn)}</span>
                    {history.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${ZONES[m.zone]}, ${monthName(m.movedOn)}`}
                        onClick={() => actions.removeMove(person.id, m.movedOn)}
                        className="-mr-2 flex h-10 w-10 items-center justify-center text-[#86868b] hover:text-[#d70015]"
                      >
                        <X size={15} aria-hidden />
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              <details className="mt-1">
                <summary className="cursor-pointer py-2 text-[15px] text-[#0066cc]">
                  Add an earlier time
                </summary>
                <div className="space-y-3 pt-2">
                  <MonthPicker
                    label="Since"
                    year={past[0]}
                    month={past[1]}
                    onChange={(y, m) => setPast([y, m])}
                  />
                  <Choices label="Distance then" options={zoneOptions} value={pastZone} onChange={setPastZone} />
                  <button
                    type="button"
                    disabled={!past[0] || !past[1]}
                    onClick={() => {
                      actions.move(person.id, pastZone, `${past[0]}-${past[1]}-01`)
                      setPast(['', ''])
                    }}
                    className="min-h-11 rounded-full bg-[#f0f0f3] px-5 text-[15px] font-medium disabled:text-[#86868b]"
                  >
                    Add to history
                  </button>
                </div>
              </details>
            </section>
          )}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-[#e8e8ed] px-6 py-4">
          {person ? (
            <button
              type="button"
              onClick={() => setDeleting(true)}
              className="min-h-11 text-[16px] text-[#d70015]"
            >
              Delete
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={save} className={primaryButton}>
            {person ? 'Save' : 'Add'}
          </button>
        </footer>
      </div>
    </Sheet>
  )
}
