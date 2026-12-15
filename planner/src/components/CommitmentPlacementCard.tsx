import { useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { ArrowRight, GripVertical, Plus, Trash2 } from 'lucide-react'
import type { WeekCommitment, WeekCommitmentPlacement } from '../types/weekCommitment'
import { isPlacementComplete } from '../types/weekCommitment'
import {
  commitmentPlacementDragId,
  type CommitmentPlacementDragData,
} from '../lib/taskDnd'
import { TaskCheckbox } from './TaskCheckbox'

interface CommitmentPlacementCardProps {
  placement: WeekCommitmentPlacement
  commitment: WeekCommitment
  onToggleDone: () => void
  onToggleTask: (taskId: string) => void
  onAddTask: (label: string) => void
  onDeleteTask: (taskId: string) => void
  onRenameTask: (taskId: string, label: string) => void
  onPostpone: () => void
  onRemove: () => void
}

export function CommitmentPlacementCard({
  placement,
  commitment,
  onToggleDone,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  onRenameTask,
  onPostpone,
  onRemove,
}: CommitmentPlacementCardProps) {
  const [showAdd, setShowAdd] = useState(false)
  const [draft, setDraft] = useState('')
  const complete = isPlacementComplete(placement)

  const data: CommitmentPlacementDragData = {
    type: 'commitment-placement',
    placementId: placement.id,
    dayKey: placement.dayKey,
    title: commitment.title,
    color: commitment.color,
  }

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: commitmentPlacementDragId(placement.id),
    data,
  })

  const doneCount = placement.tasks.filter((t) => t.done).length
  const total = placement.tasks.length

  const submitAdd = () => {
    const label = draft.trim()
    if (!label) return
    onAddTask(label)
    setDraft('')
    setShowAdd(false)
  }

  return (
    <div
      ref={setNodeRef}
      className={`group/card relative rounded-xl border px-3 py-2.5 shadow-sm transition-all duration-150 hover:shadow-md ${
        isDragging ? 'opacity-50 ring-2 ring-[#007AFF]/25' : ''
      } ${complete ? 'opacity-55' : ''}`}
      style={{
        backgroundColor: complete ? `${commitment.color}08` : `${commitment.color}12`,
        borderColor: complete ? `${commitment.color}28` : `${commitment.color}40`,
      }}
    >
      <div className="mb-0 flex items-start gap-1">
        <button
          type="button"
          className="mt-0.5 cursor-grab touch-none rounded p-0.5 text-muted opacity-60 hover:opacity-100 active:cursor-grabbing"
          aria-label="드래그하여 다른 요일로 이동"
          {...listeners}
          {...attributes}
        >
          <GripVertical size={14} />
        </button>

        <span
          className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150 ${
            complete
              ? 'border-transparent bg-[#007AFF] text-white check-pop'
              : 'border-[#C7C7CC] bg-white group-hover/card:border-[#AEAEB2]'
          }`}
          onClick={(e) => {
            e.stopPropagation()
            onToggleDone()
          }}
          role="checkbox"
          aria-checked={complete}
          aria-label={complete ? '블록 완료 취소' : '블록 완료'}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              onToggleDone()
            }
          }}
        >
          {complete && (
            <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
              <path
                d="M1 4L3.5 6.5L9 1"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: commitment.color }}
            />
            <h3
              className={`min-w-0 break-words text-[13px] font-semibold leading-tight ${
                complete ? 'line-through opacity-80' : ''
              }`}
              style={{ color: commitment.color }}
            >
              {commitment.title}
            </h3>
          </div>
          {!complete && total > 0 && (
            <p className="mt-0.5 pl-3.5 text-[10px] text-muted">
              {doneCount}/{total}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onPostpone()
          }}
          className="rounded p-1 text-muted opacity-0 transition-opacity hover:bg-white/80 hover:text-[#007AFF] group-hover/card:opacity-100"
          aria-label="다음날로 미루기"
          title="다음날로 미루기"
        >
          <ArrowRight size={13} strokeWidth={2.25} />
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="rounded p-1 text-muted opacity-0 transition-opacity hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] group-hover/card:opacity-100"
          aria-label="배치 제거 (풀로 반환)"
          title="배치 제거"
        >
          <Trash2 size={13} />
        </button>
      </div>

      {!complete && (
        <>
          <ul className="mt-1 space-y-0.5">
            {placement.tasks
              .slice()
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((task) => (
                <li key={task.id}>
                  <TaskCheckbox
                    label={task.label}
                    checked={task.done}
                    oneOff={!task.repeatWeekly}
                    onChange={() => onToggleTask(task.id)}
                    onRename={(label) => onRenameTask(task.id, label)}
                    onDelete={() => onDeleteTask(task.id)}
                  />
                </li>
              ))}
          </ul>

          {showAdd ? (
            <div className="mt-1.5 flex gap-1">
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    submitAdd()
                  }
                  if (e.key === 'Escape') {
                    setShowAdd(false)
                    setDraft('')
                  }
                }}
                placeholder="서브태스크…"
                className="min-w-0 flex-1 rounded-lg border border-hairline bg-white px-2 py-1 text-[11px] outline-none focus:border-[#007AFF]/40"
              />
              <button
                type="button"
                onClick={submitAdd}
                className="rounded-lg bg-[#007AFF] px-2 py-1 text-[10px] font-medium text-white"
              >
                Add
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg py-1 text-[11px] text-muted opacity-70 transition-opacity hover:bg-white/60 hover:opacity-100"
            >
              <Plus size={12} />
              Task
            </button>
          )}
        </>
      )}
    </div>
  )
}
