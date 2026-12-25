import { useEffect } from 'react'
import { todayKey } from '../types/compass'
import type { MailboxActions } from './useMailbox'

const SHOWN_KEY = 'planner:mailboxNotifiedOn'

type BadgeNavigator = Navigator & {
  setAppBadge?: (n?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

/** Dock/home-screen badge plus one notification a day while the planner is open. */
export function useMailboxNotifications(mailbox: MailboxActions): void {
  const { loading, unreadCount, duePrompts, dueLetters } = mailbox

  useEffect(() => {
    if (loading) return
    const nav = navigator as BadgeNavigator
    const badge = unreadCount > 0 ? nav.setAppBadge?.(unreadCount) : nav.clearAppBadge?.()
    void badge?.catch(() => {})

    if (unreadCount === 0) return
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    try {
      if (localStorage.getItem(SHOWN_KEY) === todayKey()) return
      const body =
        unreadCount > 1
          ? `${unreadCount} things are waiting for you.`
          : (duePrompts[0]?.body ??
            (dueLetters.length ? 'A letter from your past self has arrived.' : ''))
      new Notification('Mailbox', { body, tag: 'mailbox-due' })
      localStorage.setItem(SHOWN_KEY, todayKey())
    } catch {
      // Some mobile browsers only allow notifications from a service worker.
    }
  }, [loading, unreadCount, duePrompts, dueLetters])
}
