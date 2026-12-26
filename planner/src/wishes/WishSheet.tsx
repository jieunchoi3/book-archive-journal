import { useState } from 'react'
import { todayKey } from '../types/compass'
import { PhotoPicker, type PhotoChange } from './PhotoPicker'
import { BucketFields } from './BucketFields'
import { AskFirst, Sheet, field, primary } from './Sheet'
import { Stars } from './Stars'
import { useWishPage } from './page'
import { BUCKET, useWishes, type Wish, type WishPatch } from './useWishes'

const dayOf = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function WishSheet({ wish, onClose }: { wish: Wish; onClose: () => void }) {
  const { lists, update, setPhoto, remove } = useWishes()
  const { say } = useWishPage()
  const list = lists.find((l) => l.id === wish.listId)
  const mine = !wish.ready
  const done = Boolean(wish.doneAt)

  const [title, setTitle] = useState(wish.title)
  const [note, setNote] = useState(wish.note)
  const [listId, setListId] = useState(wish.listId)
  const [picture, setPicture] = useState<PhotoChange>(undefined)
  const [memory, setMemory] = useState<PhotoChange>(undefined)
  const [thoughts, setThoughts] = useState(wish.thoughts)
  const [rating, setRating] = useState(wish.rating)
  const [date, setDate] = useState(wish.doneAt ? dayOf(wish.doneAt) : todayKey())
  const [asking, setAsking] = useState<'delete' | 'undo' | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const patch: WishPatch = {}
  if (mine && title.trim() && title.trim() !== wish.title) patch.title = title.trim()
  if (mine && note.trim() !== wish.note) patch.note = note.trim()
  if (mine && listId !== wish.listId) {
    patch.listId = listId
    // Moving into a category keeps it on the bucket list.
    patch.bucket = wish.bucket || listId === BUCKET
  }
  if (done) {
    if (thoughts.trim() !== wish.thoughts) patch.thoughts = thoughts.trim()
    if (rating !== wish.rating) patch.rating = rating
    if (date && date !== dayOf(wish.doneAt!))
      patch.doneAt = new Date(`${date}T12:00:00`).toISOString()
  }
  const dirty = Object.keys(patch).length > 0 || picture !== undefined || memory !== undefined

  const save = async () => {
    setSaving(true)
    setFailed(false)
    try {
      if (Object.keys(patch).length) update(wish.id, patch)
      if (picture !== undefined) await setPhoto(wish.id, 'picture', picture)
      if (memory !== undefined) await setPhoto(wish.id, 'photo', memory)
      onClose()
    } catch (e) {
      console.error('[wishes] photo failed', e)
      setFailed(true)
      setSaving(false)
    }
  }
  const undo = () => {
    update(wish.id, { doneAt: null, rating: null, thoughts: '' })
    if (wish.photo) void setPhoto(wish.id, 'photo', null)
    onClose()
  }

  return (
    <Sheet
      title={!list ? 'Set aside' : list.id === BUCKET ? 'Bucket list' : `${list.emoji} ${list.title}`}
      onClose={onClose}
      footer={
        <>
          {failed && (
            <p role="alert" className="mb-3 text-[15px] text-[#d70015]">
              Couldn’t read that photo. Try another one.
            </p>
          )}
          {wish.asideAt ? (
            <button
              type="button"
              onClick={() => {
                update(wish.id, { asideAt: null })
                onClose()
              }}
              className={`w-full ${primary}`}
            >
              Bring it back
            </button>
          ) : done || dirty ? (
            <button
              type="button"
              disabled={!dirty || saving || (mine && !title.trim())}
              onClick={() => void save()}
              className={`w-full ${primary}`}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => update(wish.id, { doneAt: new Date().toISOString() })}
              className={`w-full ${primary}`}
            >
              I did it
            </button>
          )}
        </>
      }
    >
      {mine ? (
        <textarea
          aria-label="Title"
          rows={1}
          value={title}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
          className="-mx-2 block w-[calc(100%+1rem)] resize-none rounded-[12px] px-2 py-1 text-[26px] font-semibold leading-tight tracking-[-0.018em] outline-none [field-sizing:content] focus:bg-[#f5f5f7]"
        />
      ) : (
        <h3 className="py-1 text-[26px] font-semibold leading-tight tracking-[-0.018em]">
          {wish.title}
        </h3>
      )}
      {!mine && wish.note && (
        <p className="mt-1 text-[16px] leading-relaxed text-[#6e6e73]">{wish.note}</p>
      )}

      {!done && !wish.asideAt && (
        <div className="mt-3">
          <BucketFields
            bucket={wish.bucket}
            locked={wish.listId === BUCKET}
            plan={wish.plan}
            onBucket={(bucket) => update(wish.id, { bucket })}
            onPlan={(plan) => update(wish.id, { plan })}
          />
        </div>
      )}

      {done && (
        <div className="mt-4 space-y-5">
          <PhotoPicker
            current={wish.photo}
            change={memory}
            onChange={setMemory}
            label="Add a photo of it"
          />
          <Stars value={rating} onChange={setRating} />
          <label className="block text-[14px] text-[#6e6e73]">
            How was it?
            <textarea
              rows={3}
              value={thoughts}
              onChange={(e) => setThoughts(e.target.value)}
              className={`${field} resize-y leading-relaxed`}
            />
          </label>
          <label className="block text-[14px] text-[#6e6e73]">
            When you did it
            <input
              type="date"
              value={date}
              max={todayKey()}
              onChange={(e) => setDate(e.target.value)}
              className={`${field} min-h-[48px]`}
            />
          </label>
        </div>
      )}

      {mine && (
        <div className="mt-5 space-y-4">
          <label className="block text-[14px] text-[#6e6e73]">
            Note
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={`${field} resize-y leading-relaxed`}
            />
          </label>
          <label className="block text-[14px] text-[#6e6e73]">
            Category
            <select
              value={listId}
              onChange={(e) => setListId(e.target.value)}
              className={`${field} min-h-[48px]`}
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.emoji} {l.title}
                </option>
              ))}
            </select>
          </label>
          {!done && <PhotoPicker current={wish.picture} change={picture} onChange={setPicture} />}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-x-7">
        {asking === null && done && (
          <button
            type="button"
            onClick={() =>
              wish.photo || wish.thoughts || wish.rating ? setAsking('undo') : undo()
            }
            className="min-h-11 text-[15px] text-[#6e6e73]"
          >
            Not done after all
          </button>
        )}
        {asking === null && !done && !wish.asideAt && (
          <button
            type="button"
            onClick={() => {
              update(wish.id, { asideAt: new Date().toISOString() })
              onClose()
              say('Set aside. You’ll find it at the bottom of Lists.', {
                label: 'Undo',
                run: () => update(wish.id, { asideAt: null }),
              })
            }}
            className="min-h-11 text-[15px] text-[#6e6e73]"
          >
            Set aside
          </button>
        )}
        {asking === 'undo' ? (
          <AskFirst
            asking
            onAsk={() => setAsking(null)}
            label=""
            question="Its photo, rating and what you wrote will be removed."
            yes="Remove them"
            onYes={undo}
          />
        ) : (
          <AskFirst
            asking={asking === 'delete'}
            onAsk={(a) => setAsking(a ? 'delete' : null)}
            label="Delete"
            question="Delete this for good? You can’t get it back."
            yes="Delete"
            onYes={() => {
              remove(wish.id)
              onClose()
            }}
          />
        )}
      </div>
    </Sheet>
  )
}
