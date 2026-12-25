import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MailboxLetter, MailboxPrompt, MailboxStore } from '../types/mailbox'
import { MAILBOX_ENVELOPE_COLORS } from '../types/mailbox'
import {
  deleteMailboxLetter,
  deleteMailboxPrompt,
  loadMailbox,
  loadMailboxLocal,
  markMailboxPendingUpload,
  persistMailbox,
  saveMailboxLocal,
} from '../lib/mailboxStorage'
import { addDays, todayKey } from '../types/compass'
import { nextDueAfterAnswer } from '../lib/mailboxSchedule'
import { generateId } from '../lib/weekUtils'
import { useAuth } from './useAuth'

export interface MailboxActions {
  loading: boolean
  syncError: string | null
  prompts: MailboxPrompt[]
  letters: MailboxLetter[]
  unreadCount: number
  duePrompts: MailboxPrompt[]
  dueLetters: MailboxLetter[]
  waitingLetters: MailboxLetter[]
  waitingPrompts: MailboxPrompt[]
  archiveLetters: MailboxLetter[]
  answersForPrompt: (promptId: string) => MailboxLetter[]
  refresh: () => Promise<void>
  sendScheduledLetter: (input: {
    body: string
    deliverInDays: number
    envelopeColor?: string
  }) => Promise<void>
  /** Adds questions without an answer; they open on firstAskOn. */
  createQuestions: (bodies: string[], cadenceDays: number, firstAskOn: string) => void
  updateQuestion: (
    promptId: string,
    patch: Partial<Pick<MailboxPrompt, 'body' | 'cadenceDays' | 'nextDueOn'>>,
  ) => void
  submitPromptAnswer: (
    promptId: string,
    body: string,
    feeling?: number | null,
    writtenOn?: string,
  ) => Promise<void>
  editLetter: (letterId: string, body: string) => void
  openScheduledLetter: (letterId: string) => Promise<void>
  deactivatePrompt: (promptId: string) => Promise<void>
  deletePrompt: (promptId: string) => Promise<void>
  deleteLetter: (letterId: string) => Promise<void>
  randomSurpriseLetter: () => MailboxLetter | null
}

export function useMailbox(): MailboxActions {
  const { user } = useAuth()
  const userId = user.id
  const [store, setStore] = useState<MailboxStore>(() => loadMailboxLocal(userId))
  const [loading, setLoading] = useState(true)
  const [syncError, setSyncError] = useState<string | null>(null)
  const storeRef = useRef(store)

  useEffect(() => {
    storeRef.current = store
  }, [store])

  const applyStore = useCallback(
    (next: MailboxStore, pushCloud = true) => {
      storeRef.current = next
      setStore(next)
      saveMailboxLocal(userId, next)
      if (pushCloud && userId) {
        void persistMailbox(userId, next).catch((e) => {
          console.error('[mailbox] persist failed', e)
          setSyncError(e instanceof Error ? e.message : 'Mailbox sync failed')
        })
      }
    },
    [userId],
  )

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const merged = await loadMailbox(userId)
      applyStore(merged, false)
      setSyncError(null)
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : 'Could not load mailbox')
    } finally {
      setLoading(false)
    }
  }, [applyStore, userId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const flush = () => {
      void persistMailbox(userId, storeRef.current).catch((e) =>
        console.error('[mailbox] flush failed', e),
      )
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
      else void refresh()
    }
    const onOnline = () => void refresh()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('pagehide', flush)
    }
  }, [refresh, userId])

  const today = todayKey()

  const duePrompts = useMemo(
    () =>
      store.prompts
        .filter((p) => p.isActive && p.nextDueOn <= today)
        .sort(
          (a, b) =>
            a.nextDueOn.localeCompare(b.nextDueOn) || a.createdAt.localeCompare(b.createdAt),
        ),
    [store.prompts, today],
  )

  const dueLetters = useMemo(
    () =>
      store.letters
        .filter(
          (l) =>
            l.kind === 'scheduled_letter' && l.deliverOn <= today && !l.openedAt,
        )
        .sort((a, b) => a.deliverOn.localeCompare(b.deliverOn)),
    [store.letters, today],
  )

  const waitingLetters = useMemo(
    () =>
      store.letters
        .filter((l) => l.kind === 'scheduled_letter' && l.deliverOn > today && !l.openedAt)
        .sort((a, b) => a.deliverOn.localeCompare(b.deliverOn)),
    [store.letters, today],
  )

  const waitingPrompts = useMemo(
    () =>
      store.prompts
        .filter((p) => p.isActive && p.nextDueOn > today)
        .sort(
          (a, b) =>
            a.nextDueOn.localeCompare(b.nextDueOn) || a.createdAt.localeCompare(b.createdAt),
        ),
    [store.prompts, today],
  )

  const archiveLetters = useMemo(
    () =>
      store.letters
        .filter(
          (l) =>
            l.openedAt ||
            l.kind === 'prompt_answer' ||
            (l.kind === 'scheduled_letter' && l.deliverOn <= today && l.openedAt),
        )
        .sort((a, b) => b.writtenOn.localeCompare(a.writtenOn)),
    [store.letters],
  )

  const unreadCount = duePrompts.length + dueLetters.length

  const answersForPrompt = useCallback(
    (promptId: string) =>
      store.letters
        .filter((l) => l.kind === 'prompt_answer' && l.promptId === promptId)
        .sort(
          (a, b) =>
            b.writtenOn.localeCompare(a.writtenOn) || b.createdAt.localeCompare(a.createdAt),
        ),
    [store.letters],
  )

  const sendScheduledLetter = useCallback(
    async (input: { body: string; deliverInDays: number; envelopeColor?: string }) => {
      const trimmed = input.body.trim()
      if (!trimmed) return
      const writtenOn = todayKey()
      const deliverOn = addDays(writtenOn, Math.max(1, input.deliverInDays))
      const now = new Date().toISOString()
      const letterId = generateId()
      const letter: MailboxLetter = {
        id: letterId,
        userId,
        kind: 'scheduled_letter',
        promptId: null,
        body: trimmed,
        writtenOn,
        deliverOn,
        openedAt: null,
        feeling: null,
        createdAt: now,
      }
      markMailboxPendingUpload(userId, [letterId])
      applyStore({ ...storeRef.current, letters: [...storeRef.current.letters, letter] })
    },
    [applyStore, userId],
  )

  const createQuestions = useCallback(
    (bodies: string[], cadenceDays: number, firstAskOn: string) => {
      const base = Date.now()
      const prompts = bodies
        .map((b) => b.trim())
        .filter(Boolean)
        .map(
          (body, i): MailboxPrompt => ({
            id: generateId(),
            userId,
            body,
            cadenceDays: Math.max(1, cadenceDays),
            nextDueOn: firstAskOn,
            isActive: true,
            envelopeColor: MAILBOX_ENVELOPE_COLORS[0],
            // 1ms apart keeps the set in its written order
            createdAt: new Date(base + i).toISOString(),
          }),
        )
      if (!prompts.length) return
      markMailboxPendingUpload(
        userId,
        prompts.map((p) => p.id),
      )
      applyStore({
        ...storeRef.current,
        prompts: [...storeRef.current.prompts, ...prompts],
      })
    },
    [applyStore, userId],
  )

  const updateQuestion = useCallback(
    (
      promptId: string,
      patch: Partial<Pick<MailboxPrompt, 'body' | 'cadenceDays' | 'nextDueOn'>>,
    ) => {
      markMailboxPendingUpload(userId, [promptId])
      applyStore({
        ...storeRef.current,
        prompts: storeRef.current.prompts.map((p) =>
          p.id === promptId ? { ...p, ...patch } : p,
        ),
      })
    },
    [applyStore, userId],
  )

  const submitPromptAnswer = useCallback(
    async (promptId: string, body: string, feeling?: number | null, writtenOn = todayKey()) => {
      const trimmed = body.trim()
      if (!trimmed) return
      const prompt = storeRef.current.prompts.find((p) => p.id === promptId)
      if (!prompt) return
      const now = new Date().toISOString()
      const letter: MailboxLetter = {
        id: generateId(),
        userId,
        kind: 'prompt_answer',
        promptId,
        body: trimmed,
        writtenOn,
        deliverOn: writtenOn,
        openedAt: now,
        feeling: feeling ?? null,
        createdAt: now,
      }
      markMailboxPendingUpload(userId, [letter.id, promptId])
      const nextDueOn = nextDueAfterAnswer(prompt.nextDueOn, prompt.cadenceDays, writtenOn)
      applyStore({
        prompts: storeRef.current.prompts.map((p) =>
          p.id === promptId ? { ...p, nextDueOn } : p,
        ),
        letters: [...storeRef.current.letters, letter],
      })
    },
    [applyStore, userId],
  )

  const editLetter = useCallback(
    (letterId: string, body: string) => {
      const trimmed = body.trim()
      if (!trimmed) return
      markMailboxPendingUpload(userId, [letterId])
      applyStore({
        ...storeRef.current,
        letters: storeRef.current.letters.map((l) =>
          l.id === letterId ? { ...l, body: trimmed } : l,
        ),
      })
    },
    [applyStore, userId],
  )

  const openScheduledLetter = useCallback(
    async (letterId: string) => {
      const letter = storeRef.current.letters.find((l) => l.id === letterId)
      if (!letter || letter.openedAt) return
      if (letter.deliverOn > todayKey()) return
      const openedAt = new Date().toISOString()
      markMailboxPendingUpload(userId, [letterId])
      applyStore({
        ...storeRef.current,
        letters: storeRef.current.letters.map((l) =>
          l.id === letterId ? { ...l, openedAt } : l,
        ),
      })
    },
    [applyStore, userId],
  )

  const deactivatePrompt = useCallback(
    async (promptId: string) => {
      markMailboxPendingUpload(userId, [promptId])
      applyStore({
        ...storeRef.current,
        prompts: storeRef.current.prompts.map((p) =>
          p.id === promptId ? { ...p, isActive: false } : p,
        ),
      })
    },
    [applyStore, userId],
  )

  const deletePrompt = useCallback(
    async (promptId: string) => {
      try {
        await deleteMailboxPrompt(userId, promptId)
        const next = loadMailboxLocal(userId)
        storeRef.current = next
        setStore(next)
        setSyncError(null)
      } catch (e) {
        setSyncError(e instanceof Error ? e.message : 'Delete failed')
        throw e
      }
    },
    [userId],
  )

  const deleteLetter = useCallback(
    async (letterId: string) => {
      try {
        await deleteMailboxLetter(userId, letterId)
        const next = loadMailboxLocal(userId)
        storeRef.current = next
        setStore(next)
        setSyncError(null)
      } catch (e) {
        setSyncError(e instanceof Error ? e.message : 'Delete failed')
        throw e
      }
    },
    [userId],
  )

  const randomSurpriseLetter = useCallback((): MailboxLetter | null => {
    const pool = storeRef.current.letters.filter(
      (l) => l.openedAt || l.kind === 'prompt_answer',
    )
    if (!pool.length) return null
    return pool[Math.floor(Math.random() * pool.length)] ?? null
  }, [])

  return {
    loading,
    syncError,
    prompts: store.prompts,
    letters: store.letters,
    unreadCount,
    duePrompts,
    dueLetters,
    waitingLetters,
    waitingPrompts,
    archiveLetters,
    answersForPrompt,
    refresh,
    sendScheduledLetter,
    createQuestions,
    updateQuestion,
    editLetter,
    submitPromptAnswer,
    openScheduledLetter,
    deactivatePrompt,
    deletePrompt,
    deleteLetter,
    randomSurpriseLetter,
  }
}
