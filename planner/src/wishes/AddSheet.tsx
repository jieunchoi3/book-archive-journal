import { useState } from 'react'
import { PhotoPicker, type PhotoChange } from './PhotoPicker'
import { PlanSelect } from './PlanSelect'
import { Sheet, field, primary } from './Sheet'
import type { Plan } from './plan'
import { useWishPage } from './page'
import { BUCKET, useWishes } from './useWishes'

export function AddSheet({ listId = BUCKET, onClose }: { listId?: string; onClose: () => void }) {
  const { lists, add, setPhoto } = useWishes()
  const { say } = useWishPage()
  const [list, setList] = useState(listId)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [plan, setPlan] = useState<Plan>(null)
  const [photo, setPicture] = useState<PhotoChange>(undefined)

  const save = () => {
    const text = title.trim()
    if (!text) return
    const id = add({ listId: list, title: text, note: note.trim(), plan })
    onClose()
    say(`Added: ${text}`)
    if (photo)
      setPhoto(id, 'picture', photo).catch(() => say('Added, but that photo couldn’t be read.'))
  }

  return (
    <Sheet
      title="New wish"
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={!title.trim()}
          onClick={save}
          className={`w-full ${primary}`}
        >
          Add
        </button>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <input
          autoFocus
          aria-label="What do you want to do?"
          placeholder="What do you want to do?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={`${field} !text-[19px]`}
        />
        <div className="flex items-center justify-between gap-4 text-[16px]">
          When
          <PlanSelect label="When" value={plan} onChange={setPlan} />
        </div>
        <label className="block text-[14px] text-[#6e6e73]">
          List
          <select
            value={list}
            onChange={(e) => setList(e.target.value)}
            className={`${field} min-h-[48px]`}
          >
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.emoji} {l.title}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[14px] text-[#6e6e73]">
          Note
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={`${field} resize-y`}
          />
        </label>
        <PhotoPicker current={null} change={photo} onChange={setPicture} />
      </form>
    </Sheet>
  )
}
