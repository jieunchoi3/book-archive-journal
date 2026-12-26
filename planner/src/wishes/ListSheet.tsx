import { useState } from 'react'
import { PhotoPicker, type PhotoChange } from './PhotoPicker'
import { AskFirst, Sheet, field, primary } from './Sheet'
import { useWishPage } from './page'
import { BUCKET, useWishes, type WishList } from './useWishes'

const EMOJIS = [
  '📝', '⭐', '🎬', '📚', '🎵', '🍽️', '🧀', '✈️', '🏙️', '🏞️', '🎨', '🧶', '🏊', '🌊', '☕', '🍰',
  '🎭', '🏛️', '🎮', '🌸', '🍂', '❄️', '☀️', '🏕️', '🚲', '📷', '💃', '🧘', '🍷', '🎉', '💌', '🌿',
]

export function ListSheet({ list, onClose }: { list?: WishList; onClose: () => void }) {
  const { addList, updateList, setCover, removeList } = useWishes()
  const { go, say } = useWishPage()
  const [title, setTitle] = useState(list?.title ?? '')
  const [emoji, setEmoji] = useState(list?.emoji ?? EMOJIS[0])
  const [cover, setCoverChange] = useState<PhotoChange>(undefined)
  const [asking, setAsking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const save = async () => {
    const name = title.trim()
    if (!name || saving) return
    setSaving(true)
    setFailed(false)
    const id = list?.id ?? addList(name, emoji)
    if (list && !list.ready && (name !== list.title || emoji !== list.emoji))
      updateList(id, { title: name, emoji })
    try {
      if (cover !== undefined) await setCover(id, cover)
      onClose()
    } catch {
      if (list) {
        setFailed(true)
        setSaving(false)
        return
      }
      onClose()
      say('List made, but that cover couldn’t be read.')
    }
    if (!list) go({ tab: 'lists', id })
  }

  return (
    <Sheet
      title={list ? list.title : 'New list'}
      onClose={onClose}
      footer={
        <>
          {failed && (
            <p role="alert" className="mb-3 text-[15px] text-[#d70015]">
              Couldn’t read that photo. Try another one.
            </p>
          )}
          <button
            type="button"
            disabled={!title.trim() || saving}
            onClick={() => void save()}
            className={`w-full ${primary}`}
          >
            {list ? 'Save' : 'Make list'}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {!list?.ready && (
          <>
            <input
              aria-label="Name"
              placeholder="Name your list"
              autoFocus={!list}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void save()
              }}
              className={`${field} !text-[19px]`}
            />
            <div role="group" aria-label="Emoji" className="-mx-1.5 grid grid-cols-8">
              {[...new Set([emoji, ...EMOJIS])].map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-pressed={e === emoji}
                  onClick={() => setEmoji(e)}
                  className={`flex h-11 items-center justify-center rounded-[12px] text-[23px] ${
                    e === emoji ? 'bg-[#e9e4fb]' : ''
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
          </>
        )}
        <PhotoPicker
          current={list?.cover ?? null}
          change={cover}
          onChange={setCoverChange}
          label="Add a cover"
        />
      </div>
      {list && list.id !== BUCKET && (
        <div className="mt-6 flex flex-wrap items-center gap-x-7">
          {!asking && (
            <button
              type="button"
              onClick={() => {
                updateList(list.id, { asideAt: new Date().toISOString() })
                onClose()
                go({ tab: 'lists' })
                say('List set aside.', {
                  label: 'Undo',
                  run: () => updateList(list.id, { asideAt: null }),
                })
              }}
              className="min-h-11 text-[15px] text-[#6e6e73]"
            >
              Set aside
            </button>
          )}
          <AskFirst
            asking={asking}
            onAsk={setAsking}
            label="Delete list"
            question={`Delete “${list.title}” and everything in it (${list.total})? You can’t get it back.`}
            yes="Delete list"
            onYes={() => {
              removeList(list.id)
              onClose()
              go({ tab: 'lists' })
            }}
          />
        </div>
      )}
    </Sheet>
  )
}
