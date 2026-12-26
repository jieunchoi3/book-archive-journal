import { Suspense, lazy, useMemo, useState, type ReactNode } from 'react'
import { AuthProvider } from './components/AuthProvider'
import { useAuth } from './hooks/useAuth'
import { PlannerDataProvider, usePlannerData } from './context/PlannerDataContext'
import { WeekCommitmentProvider } from './context/WeekCommitmentContext'
import { usePlanner } from './hooks/usePlanner'
import { useItems } from './hooks/useItems'
import { useExpenses } from './hooks/useExpenses'
import { useSnapBookings, type SnapExpenseBridge } from './hooks/useSnapBookings'
import { useLinkedApps } from './hooks/useLinkedApps'
import { useCompass } from './hooks/useCompass'
import { ImportLocalDataBanner } from './components/ImportLocalDataBanner'
import { WeekView } from './components/WeekView'
import { MonthCalendarView } from './components/MonthCalendarView'
import { DiaryView } from './components/DiaryView'
import { ExpenseView } from './components/ExpenseView'
import { SnapView } from './components/SnapView'
import { TasteStickerView } from './components/TasteStickerView'
import { CompassView } from './components/CompassView'
import { MailboxView } from './components/MailboxView'
import { PeopleView } from './components/PeopleView'
import { useMailbox } from './hooks/useMailbox'
import { useMailboxNotifications } from './hooks/useMailboxNotifications'
import { BottomNav, type AppView } from './components/BottomNav'
import type { CompassRoute } from './types/compass'
import { DAY_KEYS, type DayKey } from './types/planner'
import { getDateKeyForDay } from './lib/weekUtils'
import { todayKey } from './types/compass'

const WishesView = lazy(() => import('./wishes/WishesView'))

function AppContent() {
  const [view, setView] = useState<AppView>('weekly')
  const [bestYear, setBestYear] = useState<number | undefined>()
  const [compassRoute, setCompassRoute] = useState<CompassRoute>({
    page: 'overview',
  })
  const planner = usePlanner()
  const items = useItems(planner.weekStart)
  const expenses = useExpenses()
  const snapExpenseBridge = useMemo<SnapExpenseBridge | undefined>(() => {
    if (expenses.loading) return undefined
    return {
      upsertSnapIncome: (booking, linkedTransactionId) =>
        expenses.upsertSnapIncomeTransaction(booking, linkedTransactionId),
      removeSnapIncome: (id) => expenses.deleteTransaction(id),
      hasTransaction: (id) => expenses.hasTransaction(id),
    }
  }, [
    expenses.loading,
    expenses.upsertSnapIncomeTransaction,
    expenses.deleteTransaction,
    expenses.hasTransaction,
  ])
  const snap = useSnapBookings(snapExpenseBridge)
  const linkedApps = useLinkedApps()
  const compass = useCompass()
  const mailbox = useMailbox()
  useMailboxNotifications(mailbox)

  const openCompassAsk = (questionId?: string) => {
    setCompassRoute(
      questionId
        ? { page: 'askDetail', questionId }
        : { page: 'ask' },
    )
    setView('compass')
  }

  const onAddWeeklyTask = (label: string) => {
    const today = todayKey()
    let dayKey: DayKey = 'mon'
    for (const k of DAY_KEYS) {
      if (getDateKeyForDay(planner.weekStart, k) === today) {
        dayKey = k
        break
      }
    }
    const day = planner.template.days.find((d) => d.key === dayKey)
    const block = day?.blocks[0]
    if (!block) return
    planner.addTask(dayKey, block.id, `Compass · ${label}`, null)
    setView('weekly')
  }

  return (
    <>
      <ImportLocalDataBanner />
      {view === 'diary' ? (
        <DiaryView expenses={expenses} />
      ) : view === 'mailbox' ? (
        <MailboxView
          mailbox={mailbox}
          onOpenBest={(year) => {
            setBestYear(year)
            setView('taste')
          }}
        />
      ) : view === 'people' ? (
        <PeopleView />
      ) : view === 'wishes' ? (
        <Suspense fallback={<div className="mailbox-page min-h-screen" />}>
          <WishesView />
        </Suspense>
      ) : view === 'expenses' ? (
        <ExpenseView expenses={expenses} />
      ) : view === 'snap' ? (
        <SnapView snap={snap} />
      ) : view === 'taste' ? (
        <TasteStickerView initialBestYear={bestYear} />
      ) : view === 'compass' ? (
        <CompassView
          compass={compass}
          route={compassRoute}
          onRouteChange={setCompassRoute}
          onAddWeeklyTask={onAddWeeklyTask}
        />
      ) : view === 'weekly' ? (
        <WeekView
          template={planner.template}
          weekStart={planner.weekStart}
          planner={planner}
          items={items}
          linkedApps={linkedApps}
          compass={compass}
          onOpenCompassAsk={openCompassAsk}
        />
      ) : (
        <MonthCalendarView
          items={items}
          planner={planner}
          linkedApps={linkedApps}
          onOpenWeekly={() => setView('weekly')}
        />
      )}
      <BottomNav
        active={view}
        onChange={(v) => {
          setBestYear(undefined)
          if (v === 'compass') setCompassRoute({ page: 'overview' })
          setView(v)
        }}
        badges={{
          expenses: expenses.missingLogDays.length,
          snap: snap.unpaidCount,
          compass: compass.badgeCount,
          mailbox: mailbox.unreadCount,
        }}
      />
    </>
  )
}

function WeekCommitmentBridge({ children }: { children: ReactNode }) {
  const { user, weekStart } = usePlannerData()
  return (
    <WeekCommitmentProvider userId={user.id} weekStart={weekStart}>
      {children}
    </WeekCommitmentProvider>
  )
}

function PlannerRoot() {
  const { user } = useAuth()

  return (
    <PlannerDataProvider user={user} onSignOut={() => {}}>
      <WeekCommitmentBridge>
        <AppContent />
      </WeekCommitmentBridge>
    </PlannerDataProvider>
  )
}

function App() {
  return (
    <AuthProvider>
      <PlannerRoot />
    </AuthProvider>
  )
}

export default App
