import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookHeart,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Hash,
  LayoutGrid,
  MessageCircle,
  Wallet,
  X,
} from 'lucide-react'
import { useDiary, type DiaryActions } from '../hooks/useDiary'
import { useDiaryV2 } from '../hooks/useDiaryV2'
import type { ExpenseActions } from '../hooks/useExpenses'
import { useAuth } from '../hooks/useAuth'
import { loadAllDiaryEntriesLocal, clearDiaryTagsForFolder } from '../lib/diaryStorage'
import { deleteDiaryTagFolder, loadDiaryTagFolders, saveDiaryTagFolder } from '../lib/diaryTagStorage'
import {
  deleteDiaryV2TagFolder,
  loadDiaryV2TagFolders,
  saveDiaryV2TagFolder,
} from '../lib/diaryV2TagStorage'
import {
  buildDiaryTagTree,
  entryHasDiaryContent,
  entryMatchesTagFilter,
  filterLabel,
  formatDiaryTagLabel,
  getEntryTagFolders,
} from '../lib/diaryTags'
import {
  formatMonthYear,
  getMonthGrid,
  getTodayKey,
  parseDateKey,
} from '../lib/weekUtils'
import {
  diaryEntryHasPhoto,
  diaryGridImageUrl,
  isDiaryEntryEmpty,
  pickPrimaryDiaryEntry,
  type DiaryEntry,
  type DiaryTagFilter,
  type DiaryTagFolder,
} from '../types/diary'
import { formatMoney, spendHeatColor } from '../types/expense'
import { DiaryDayEditor } from './DiaryDayEditor'
import { DiaryFlipBook } from './DiaryFlipBook'
import { DiaryMonthPage } from './DiaryMonthPage'
import { monthPageKey, useDiaryMonthPages } from '../hooks/useDiaryMonthPages'
import { DiaryTagSidebar } from './DiaryTagSidebar'
import { DiaryTaggedEntriesList } from './DiaryTaggedEntriesList'
import {
  notePlannerOrigin,
  PLANNER_ORIGIN_HINT_DISMISS_KEY,
} from '../lib/plannerOrigin'
import { PageSearch, type SearchSuggestion } from './PageSearch'
import { CloudDiaryCoachPanel } from './CloudDiaryCoachPanel'

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const SPEND_TOGGLE_KEY = 'planner:diaryShowSpending'
const VIEW_MODE_KEY = 'planner:diaryViewMode'

type DiaryViewMode = 'grid' | 'flip'

interface DiaryViewProps {
  expenses: ExpenseActions
}

interface DiaryViewContentProps extends DiaryViewProps {
  diary: DiaryActions
  cloudFirst: boolean
  /** Uses planner.diary_v2_entries + diary-v2-media (separate from legacy diary). */
  freshCloudTable?: boolean
}

function DiaryViewContent({
  expenses,
  diary,
  cloudFirst,
  freshCloudTable = false,
}: DiaryViewContentProps) {
  const {
    year,
    month,
    setViewMonth,
    entriesByDate,
    getEntriesForDay,
    getEntry,
    getEntryById,
    ensureHydrated,
    upsertEntry,
    createEntry,
    deleteEntry,
    loading,
    syncError,
    cloudSaveStatus,
    refreshMonth,
    uploadLocalDiaryToCloud,
    repairGridImage,
    flushPendingSave,
  } = diary
  const [recoverMessage, setRecoverMessage] = useState<string | null>(null)
  const [coachOpen, setCoachOpen] = useState(false)
  const monthPages = useDiaryMonthPages()
  const pageInput = useRef<HTMLInputElement>(null)
  /** Months with a page open on it; this switches one back to the day grid. */
  const [showDays, setShowDays] = useState(false)
  const pageKey = monthPageKey(year, month)
  const pages = monthPages.pages[pageKey] ?? []
  const hasPage = pages.length > 0
  const yearPages = Object.keys(monthPages.pages)
    .filter((k) => k.startsWith(`${year}-`))
    .sort()
  const pageYears = [...new Set(Object.keys(monthPages.pages).map((k) => Number(k.slice(0, 4))))]
    .concat(new Date().getFullYear())
    .filter((y, i, all) => all.indexOf(y) === i)
    .sort((a, b) => b - a)
  const { user } = useAuth()
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  const [searchIndex, setSearchIndex] = useState<DiaryEntry[]>([])
  const [tagFolders, setTagFolders] = useState<DiaryTagFolder[]>([])
  const [tagFilter, setTagFilter] = useState<DiaryTagFilter>({ type: 'all' })
  const [viewMode, setViewMode] = useState<DiaryViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_MODE_KEY) === 'flip' ? 'flip' : 'grid'
    } catch {
      return 'grid'
    }
  })
  const [showSpending, setShowSpending] = useState(() => {
    try {
      return localStorage.getItem(SPEND_TOGGLE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [originHint, setOriginHint] = useState<{
    previousOrigin: string
  } | null>(() => {
    try {
      if (localStorage.getItem(PLANNER_ORIGIN_HINT_DISMISS_KEY) === '1') return null
    } catch {
      /* ignore */
    }
    const { switched, previousOrigin } = notePlannerOrigin()
    return switched && previousOrigin ? { previousOrigin } : null
  })

  useEffect(() => {
    expenses.setMonthKey(year, month)
  }, [year, month, expenses.setMonthKey])

  useEffect(() => {
    let cancelled = false
    if (!cloudFirst) {
      void loadAllDiaryEntriesLocal(user.id).then((all) => {
        if (!cancelled) setSearchIndex(all)
      })
    }
    const loadTags = freshCloudTable
      ? loadDiaryV2TagFolders(user.id)
      : loadDiaryTagFolders(user.id)
    void loadTags.then((folders) => {
      if (!cancelled) setTagFolders(folders)
    })
    return () => {
      cancelled = true
    }
  }, [cloudFirst, freshCloudTable, user.id])

  const allEntries = useMemo(() => {
    const byId = new Map<string, DiaryEntry>()
    for (const entry of searchIndex) byId.set(entry.id, entry)
    for (const list of Object.values(entriesByDate)) {
      for (const entry of list) byId.set(entry.id, entry)
    }
    return [...byId.values()]
  }, [searchIndex, entriesByDate])

  const tagTree = useMemo(
    () => buildDiaryTagTree(allEntries, tagFolders),
    [allEntries, tagFolders],
  )

  const filteredEntries = useMemo(() => {
    if (tagFilter.type === 'all') return []
    return allEntries.filter(
      (entry) => entryHasDiaryContent(entry) && entryMatchesTagFilter(entry, tagFilter),
    )
  }, [allEntries, tagFilter])

  const openDay = useCallback(
    async (dateKey: string, entryId?: string) => {
      setSelectedDateKey(dateKey)
      if (entryId) {
        setSelectedEntryId(entryId)
        return
      }
      const existing = getEntriesForDay(dateKey)
      if (existing.length === 0) {
        const created = await createEntry(dateKey)
        setSelectedEntryId(created.id)
        return
      }
      const primary = pickPrimaryDiaryEntry(existing) ?? existing[0]
      setSelectedEntryId(primary.id)
    },
    [createEntry, getEntriesForDay],
  )

  const handleCreateFolder = (folder: DiaryTagFolder) => {
    const save = freshCloudTable ? saveDiaryV2TagFolder : saveDiaryTagFolder
    void save(user.id, folder).then(setTagFolders)
  }

  const handleDeleteFolder = (mainTag: string, subTag?: string, entryCount = 0) => {
    const label =
      subTag !== undefined
        ? `${formatDiaryTagLabel(mainTag)} / ${formatDiaryTagLabel(subTag)}`
        : formatDiaryTagLabel(mainTag)
    const message =
      subTag !== undefined
        ? entryCount > 0
          ? `Delete ${label}? ${entryCount} note(s) will keep their main tag but lose this sub-tag.`
          : `Delete empty sub-folder ${label}?`
        : entryCount > 0
          ? `Delete ${label} and all sub-folders? Tags will be removed from ${entryCount} note(s).`
          : `Delete ${label} and all sub-folders?`

    if (!window.confirm(message)) return

    void (async () => {
      if (cloudFirst) {
        for (const entry of allEntries) {
          const folders = getEntryTagFolders(entry)
          let next = folders
          if (subTag !== undefined) {
            next = folders.filter(
              (f) => !(f.mainTag === mainTag && f.subTag === subTag),
            )
          } else {
            next = folders.filter((f) => f.mainTag !== mainTag)
          }
          if (next.length === folders.length) continue
          await upsertEntry(entry.id, { tagFolders: next })
        }
      } else {
        await clearDiaryTagsForFolder(user.id, mainTag, subTag)
        const all = await loadAllDiaryEntriesLocal(user.id)
        setSearchIndex(all)
      }
      const folders = freshCloudTable
        ? await deleteDiaryV2TagFolder(user.id, mainTag, subTag)
        : await deleteDiaryTagFolder(user.id, mainTag, subTag)
      setTagFolders(folders)
      await refreshMonth()
      setTagFilter((current) => {
        if (current.type === 'all') return current
        if (subTag !== undefined) {
          return current.type === 'sub' &&
            current.mainTag === mainTag &&
            current.subTag === subTag
            ? { type: 'all' }
            : current
        }
        return current.mainTag === mainTag ? { type: 'all' } : current
      })
    })()
  }

  const handleTagsChange = (entryFolders: DiaryTagFolder[]) => {
    if (!entryFolders.length) return
    void (async () => {
      let folders = tagFolders
      for (const folder of entryFolders) {
        const saveTag = freshCloudTable ? saveDiaryV2TagFolder : saveDiaryTagFolder
        folders = await saveTag(user.id, {
          mainTag: folder.mainTag,
          subTag: folder.subTag,
        })
      }
      setTagFolders(folders)
    })()
  }

  const searchSuggestions = useMemo((): SearchSuggestion[] => {
    return Object.values(allEntries)
      .filter((e) => !isDiaryEntryEmpty(e) || diaryEntryHasPhoto(e))
      .map((e) => {
        const label = parseDateKey(e.dateKey).toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
        const snippet = e.body.trim().replace(/\s+/g, ' ').slice(0, 80)
        return {
          id: e.id,
          title: e.title.trim() || (diaryEntryHasPhoto(e) ? 'Photo diary' : 'Diary entry'),
          subtitle: snippet || label,
          meta: label,
          haystack: [
            e.body,
            e.dateKey,
            ...getEntryTagFolders(e).flatMap((folder) =>
              [folder.mainTag, folder.subTag].filter(Boolean),
            ),
          ].filter((v): v is string => Boolean(v)),
        }
      })
  }, [allEntries])

  useEffect(() => {
    try {
      localStorage.setItem(SPEND_TOGGLE_KEY, showSpending ? '1' : '0')
    } catch {
      // ignore
    }
  }, [showSpending])

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode)
    } catch {
      // ignore
    }
  }, [viewMode])

  useEffect(() => {
    if (!selectedEntryId) return
    void ensureHydrated(selectedEntryId)
  }, [selectedEntryId, ensureHydrated])

  const weeks = useMemo(() => getMonthGrid(year, month), [year, month])
  const todayKey = getTodayKey()
  const isCurrentMonth =
    year === new Date().getFullYear() && month === new Date().getMonth()

  const maxSpend = useMemo(() => {
    const values = Object.values(expenses.spentByDate)
    return values.length ? Math.max(...values) : 0
  }, [expenses.spentByDate])

  const goPrevMonth = () => {
    if (month === 0) setViewMonth(year - 1, 11)
    else setViewMonth(year, month - 1)
  }

  const goNextMonth = () => {
    if (month === 11) setViewMonth(year + 1, 0)
    else setViewMonth(year, month + 1)
  }

  const goToday = () => {
    const now = new Date()
    setViewMonth(now.getFullYear(), now.getMonth())
    void openDay(getTodayKey())
  }

  const selectedEntry =
    selectedEntryId != null
      ? getEntryById(selectedEntryId) ??
        (selectedDateKey ? pickPrimaryDiaryEntry(getEntriesForDay(selectedDateKey)) : null)
      : null
  const dayEntries = selectedDateKey ? getEntriesForDay(selectedDateKey) : []

  return (
    <div className="min-h-screen px-3 py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:px-4 sm:py-6 sm:pb-24 lg:px-5">
      <div className="flex w-full gap-3 sm:gap-4 lg:gap-5">
        <DiaryTagSidebar
          tree={tagTree}
          filter={tagFilter}
          onFilterChange={setTagFilter}
          onCreateFolder={handleCreateFolder}
          onDeleteFolder={handleDeleteFolder}
        />

        <div className="min-w-0 flex-1">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FF2D55]/12 text-[#FF2D55]">
              <BookHeart size={20} />
            </div>
            <div>
              <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1C1E]">
                {freshCloudTable ? 'Cloud diary' : cloudFirst ? 'Diary (Cloud)' : 'Diary'}
              </h1>
              <p className="text-[13px] text-muted">
                {freshCloudTable
                  ? 'New Supabase table (diary_v2) — multi-device sync, separate from old diary'
                  : cloudFirst
                  ? 'Saved in Supabase — same notes on every device when you sign in'
                  : viewMode === 'flip'
                    ? 'Flip through your photo diary like an open book'
                    : 'Your photo diary — one square for each day'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {freshCloudTable && (
              <button
                type="button"
                onClick={() => setCoachOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#007AFF] px-3 py-1.5 text-[12px] font-medium text-white shadow-sm hover:bg-[#0066DD]"
              >
                <MessageCircle size={14} />
                AI coach
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'flip' ? 'grid' : 'flip'))}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
                viewMode === 'flip'
                  ? 'bg-[#C4A574] text-white shadow-sm'
                  : 'bg-[#F3E5D8] text-[#5C4033] hover:bg-[#EAD7C4]'
              }`}
              aria-pressed={viewMode === 'flip'}
            >
              {viewMode === 'flip' ? <LayoutGrid size={14} /> : <BookOpen size={14} />}
              {viewMode === 'flip' ? 'Calendar' : 'Flip book style'}
            </button>
            {viewMode === 'grid' && (
              <button
                type="button"
                onClick={() => setShowSpending((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  showSpending
                    ? 'bg-[#8B5A2B] text-white shadow-sm'
                    : 'bg-[#F3E5D8] text-[#5C4033] hover:bg-[#EAD7C4]'
                }`}
                aria-pressed={showSpending}
              >
                <Wallet size={14} />
                Show spending
              </button>
            )}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goPrevMonth}
                className="rounded-lg p-2 text-muted hover:bg-white hover:shadow-sm"
                aria-label="Previous month"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="min-w-[140px] text-center text-[15px] font-semibold text-[#1C1C1E]">
                {formatMonthYear(year, month)}
              </span>
              <button
                type="button"
                onClick={goNextMonth}
                className="rounded-lg p-2 text-muted hover:bg-white hover:shadow-sm"
                aria-label="Next month"
              >
                <ChevronRight size={18} />
              </button>
              {cloudSaveStatus === 'pending' && (
                <span className="ml-2 text-[11px] font-medium text-muted">Supabase 저장 중…</span>
              )}
              {cloudSaveStatus === 'saved' && (
                <span className="ml-2 text-[11px] font-medium text-[#34C759]">
                  Supabase 저장됨
                </span>
              )}
              {cloudSaveStatus === 'error' && (
                <span className="ml-2 text-[11px] font-medium text-[#FF3B30]">클라우드 실패</span>
              )}
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={goToday}
                  className="ml-1 rounded-lg px-3 py-1.5 text-[12px] font-medium text-[#007AFF] hover:bg-white"
                >
                  Today
                </button>
              )}
            </div>
          </div>
        </header>

        <div className="mb-4">
          <PageSearch
            placeholder="Search diary titles, notes & hashtags…"
            suggestions={searchSuggestions}
            accentClassName="text-[#FF2D55]"
            onSelect={(s) => {
              const entry = allEntries.find((e) => e.id === s.id)
              if (!entry) return
              const d = parseDateKey(entry.dateKey)
              setViewMonth(d.getFullYear(), d.getMonth())
              void openDay(entry.dateKey, entry.id)
              setTagFilter({ type: 'all' })
            }}
          />
        </div>

        {tagFilter.type !== 'all' && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#FF2D55]/8 px-3 py-2 lg:hidden">
            <Hash size={14} className="shrink-0 text-[#FF2D55]" />
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[#FF2D55]">
              {filterLabel(tagFilter)}
            </span>
            <button
              type="button"
              onClick={() => setTagFilter({ type: 'all' })}
              className="rounded-lg p-1 text-[#FF2D55] hover:bg-[#FF2D55]/10"
              aria-label="Clear tag filter"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="mb-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
          <button
            type="button"
            onClick={() => setTagFilter({ type: 'all' })}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium ${
              tagFilter.type === 'all'
                ? 'bg-[#FF2D55] text-white'
                : 'bg-white text-[#636366] ring-1 ring-hairline'
            }`}
          >
            All
          </button>
          {tagTree.map((node) => (
            <button
              key={node.mainTag}
              type="button"
              onClick={() => setTagFilter({ type: 'main', mainTag: node.mainTag })}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium ${
                tagFilter.type !== 'all' &&
                ((tagFilter.type === 'main' && tagFilter.mainTag === node.mainTag) ||
                  (tagFilter.type === 'sub' && tagFilter.mainTag === node.mainTag))
                  ? 'bg-[#FF2D55] text-white'
                  : 'bg-white text-[#636366] ring-1 ring-hairline'
              }`}
            >
              {formatDiaryTagLabel(node.mainTag)}
            </button>
          ))}
        </div>

        {tagFilter.type !== 'all' ? (
          <DiaryTaggedEntriesList
            label={filterLabel(tagFilter)}
            entries={filteredEntries}
            onOpenDay={(entry) => {
              const d = parseDateKey(entry.dateKey)
              setViewMonth(d.getFullYear(), d.getMonth())
              void openDay(entry.dateKey, entry.id)
            }}
          />
        ) : (
          <>
        {viewMode === 'grid' && showSpending && (
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <span>Spend heat</span>
            <span
              className="h-2.5 w-20 rounded-full ring-1 ring-black/5"
              style={{
                background: `linear-gradient(90deg, #FFFFFF, ${spendHeatColor(1)})`,
              }}
            />
            <span>on white — darker = spent more (photos hidden)</span>
          </div>
        )}

        {viewMode === 'grid' && pageYears.length > 1 && (
          <div role="group" aria-label="Year" className="mb-3 flex w-fit gap-1 rounded-full bg-[#E8E8ED] p-1">
            {pageYears.map((y) => (
              <button
                key={y}
                type="button"
                aria-pressed={y === year}
                onClick={() => {
                  const first = Object.keys(monthPages.pages)
                    .filter((k) => k.startsWith(`${y}-`))
                    .sort()[0]
                  setShowDays(false)
                  if (y === new Date().getFullYear()) setViewMonth(y, new Date().getMonth())
                  else if (first) setViewMonth(y, Number(first.slice(5)) - 1)
                }}
                className={`min-h-9 rounded-full px-4 text-[14px] font-medium tabular-nums ${
                  y === year ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#6E6E73]'
                }`}
              >
                {y}
              </button>
            ))}
          </div>
        )}

        {viewMode === 'grid' && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
            {yearPages.map((k) => {
              const m = Number(k.slice(5)) - 1
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={m === month && !showDays}
                  onClick={() => {
                    setShowDays(false)
                    setViewMonth(year, m)
                  }}
                  className={`min-h-9 rounded-full px-3.5 font-medium ${
                    m === month && !showDays
                      ? 'bg-[#1C1C1E] text-white'
                      : 'bg-white text-[#1C1C1E] ring-1 ring-hairline'
                  }`}
                >
                  {new Date(year, m, 1).toLocaleDateString('en-GB', { month: 'short' })}
                </button>
              )
            })}
            <input
              ref={pageInput}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              aria-label="Choose a photo page for this month"
              className="hidden"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                e.target.value = ''
                if (files.length)
                  void monthPages.upload(pageKey, files).then((ok) => {
                    if (ok) setShowDays(false)
                  })
              }}
            />
            {hasPage && (
              <button
                type="button"
                onClick={() => setShowDays((v) => !v)}
                className="min-h-9 px-2 font-medium text-[#007AFF]"
              >
                {showDays ? 'Show page' : 'Show days'}
              </button>
            )}
            <button
              type="button"
              disabled={monthPages.busy}
              onClick={() => pageInput.current?.click()}
              className="min-h-9 px-2 font-medium text-[#007AFF] disabled:opacity-50"
            >
              {monthPages.busy ? 'Saving…' : hasPage ? 'Add another page' : 'Add a photo page'}
            </button>
            {monthPages.error && (
              <p role="alert" className="w-full text-[#B42318]">
                {monthPages.error}
              </p>
            )}
          </div>
        )}

        {viewMode === 'grid' && hasPage && !showDays ? (
          <div className="flex flex-col gap-6">
            {pages.map((p, i) => {
              const label = `${formatMonthYear(year, month)}${pages.length > 1 ? `, page ${i + 1}` : ''}`
              return (
                <div key={p.name}>
                  <DiaryMonthPage src={p.url} label={label} />
                  <div className="text-center">
                    <button
                      type="button"
                      disabled={monthPages.busy}
                      onClick={() => {
                        if (window.confirm(`Remove this photo page (${label})?`))
                          void monthPages.remove(p.name)
                      }}
                      className="min-h-11 px-3 text-[13px] text-muted hover:text-[#FF3B30]"
                    >
                      Remove page
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : viewMode === 'flip' ? (
          <DiaryFlipBook
            year={year}
            month={month}
            entriesByDate={entriesByDate}
            ensureHydrated={ensureHydrated}
            onOpenDay={(dateKey, entryId) => void openDay(dateKey, entryId)}
          />
        ) : (
        <div className="overflow-hidden rounded-2xl border border-hairline bg-white shadow-sm">
          <div className="grid grid-cols-7 border-b border-hairline bg-[#FAFAFA]">
            {WEEKDAY_LABELS.map((label) => (
              <div
                key={label}
                className="py-2 text-center text-[11px] font-medium uppercase tracking-wide text-muted"
              >
                {label}
              </div>
            ))}
          </div>

          <div className="divide-y divide-hairline">
            {weeks.map((week) => (
              <div key={week[0].dateKey} className="grid grid-cols-7 divide-x divide-hairline">
                {week.map(({ dateKey, inMonth }) => {
                  const dayList = entriesByDate[dateKey]
                  const entry = pickPrimaryDiaryEntry(dayList)
                  const noteCount = dayList?.length ?? 0
                  const hasContent =
                    dayList?.some((e) => !isDiaryEntryEmpty(e) || diaryEntryHasPhoto(e)) ?? false
                  const isToday = dateKey === todayKey
                  const dayNum = parseDateKey(dateKey).getDate()
                  const spent = expenses.spentByDate[dateKey] ?? 0
                  const intensity =
                    showSpending && maxSpend > 0 && spent > 0 ? spent / maxSpend : 0
                  const hasPhoto = diaryEntryHasPhoto(entry)
                  const gridSrc = diaryGridImageUrl(entry)
                  // Heat mode paints on white only — photos hide so dark images don't skew the map.
                  const heatMode = showSpending && inMonth
                  const showHeat = heatMode && spent > 0
                  const showPhoto = Boolean(hasPhoto && gridSrc && !heatMode)
                  const heatOnWhite = showHeat
                  const darkTextOnHeat = heatOnWhite && intensity <= 0.55

                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => void openDay(dateKey)}
                      className={`group relative flex aspect-square flex-col overflow-hidden text-left transition-colors ${
                        !inMonth ? 'bg-[#FAFAFA]/70' : 'bg-white hover:bg-[#FAFAFA]'
                      } ${selectedDateKey === dateKey ? 'ring-2 ring-inset ring-[#FF2D55]/45' : ''}`}
                      style={
                        heatOnWhite
                          ? { backgroundColor: spendHeatColor(0.12 + intensity * 0.88) }
                          : undefined
                      }
                    >
                      {showPhoto ? (
                        <img
                          src={gridSrc!}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className={`absolute inset-0 h-full w-full object-cover transition-opacity ${
                            inMonth ? 'opacity-100' : 'opacity-40'
                          }`}
                          onError={() => {
                            if (entry?.id) void repairGridImage(entry.id)
                          }}
                        />
                      ) : hasPhoto && !heatMode ? (
                        <div
                          className={`absolute inset-0 animate-pulse bg-[#E8E8ED] ${
                            inMonth ? 'opacity-100' : 'opacity-40'
                          }`}
                        />
                      ) : !heatOnWhite ? (
                        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/[0.02]" />
                      ) : null}

                      <div
                        className={`absolute inset-x-0 bottom-0 px-1.5 pb-1.5 pt-8 ${
                          showPhoto
                            ? 'bg-gradient-to-t from-black/55 via-black/20 to-transparent'
                            : ''
                        }`}
                      >
                        {showHeat && (
                          <p
                            className={`mb-0.5 text-[10px] font-semibold tabular-nums sm:text-[11px] ${
                              darkTextOnHeat ? 'text-[#5C4033]' : 'text-white'
                            }`}
                          >
                            {formatMoney(spent)}
                          </p>
                        )}
                        {entry?.title && (
                          <p
                            className={`line-clamp-2 text-[10px] font-semibold leading-tight sm:text-[11px] ${
                              showPhoto
                                ? 'text-white'
                                : darkTextOnHeat
                                  ? 'text-[#1C1C1E]'
                                  : heatOnWhite
                                    ? 'text-white'
                                    : 'text-[#1C1C1E]'
                            }`}
                          >
                            {entry.title}
                          </p>
                        )}
                      </div>

                      <span
                        className={`relative z-10 m-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums sm:text-[12px] ${
                          isToday
                            ? 'bg-[#FF2D55] text-white'
                            : showPhoto
                              ? 'bg-black/35 text-white backdrop-blur-sm'
                              : heatOnWhite && !darkTextOnHeat
                                ? 'bg-black/20 text-white'
                                : inMonth
                                  ? 'text-[#1C1C1E]'
                                  : 'text-[#C7C7CC]'
                        }`}
                      >
                        {dayNum}
                      </span>

                      {noteCount > 1 && (
                        <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF2D55] px-1 text-[9px] font-bold tabular-nums text-white">
                          {noteCount}
                        </span>
                      )}
                      {hasContent && noteCount <= 1 && !showPhoto && !showHeat && (
                        <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#FF2D55]" />
                      )}
                      {heatMode && hasPhoto && (
                        <span
                          className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#FF2D55]/80"
                          title="Has diary photo"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        )}

        {loading && (
          <p className="mt-3 text-center text-[12px] text-muted">Loading diary…</p>
        )}
        {originHint && (
          <div className="mt-3 rounded-xl bg-[#FFF8E8] px-3 py-3 text-[12px] leading-relaxed text-[#5C4A32] ring-1 ring-[#E8D5C4]">
            <p className="font-medium text-[#3D3429]">Missing diary days after changing the app link?</p>
            <p className="mt-1">
              Notes are saved in this browser per website address. Open your previous bookmark once (
              <a
                href={originHint.previousOrigin}
                className="font-medium text-[#007AFF] underline"
                target="_blank"
                rel="noreferrer"
              >
                {originHint.previousOrigin.replace(/^https:\/\//, '')}
              </a>
              ), stay on Diary for a minute so they upload, then return here and tap Retry below.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void refreshMonth()}
                className="font-medium text-[#007AFF] underline"
              >
                Retry sync
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem(PLANNER_ORIGIN_HINT_DISMISS_KEY, '1')
                  } catch {
                    /* ignore */
                  }
                  setOriginHint(null)
                }}
                className="text-muted underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        {(syncError || (!cloudFirst && recoverMessage)) && (
          <div
            className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12px] ${
              syncError ? 'bg-[#FF3B30]/10 text-[#FF3B30]' : 'bg-[#007AFF]/10 text-[#007AFF]'
            }`}
          >
            <span>{syncError ? `Sync issue: ${syncError}` : recoverMessage}</span>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void refreshMonth()}
                className="font-medium underline"
              >
                Retry
              </button>
              {!cloudFirst && (
                <button
                  type="button"
                  onClick={() => {
                    setRecoverMessage(null)
                    void uploadLocalDiaryToCloud()
                      .then(({ pushed }) => {
                        setRecoverMessage(
                          pushed > 0
                            ? `이 기기에서 ${pushed}개 일기를 Supabase에 올렸어요.`
                            : '올릴 로컬 일기가 없거나 이미 동기화된 상태예요.',
                        )
                      })
                      .catch(() => {})
                  }}
                  className="font-medium underline"
                >
                  이 기기 → Supabase 업로드
                </button>
              )}
            </div>
          </div>
        )}
        {!cloudFirst && !syncError && !recoverMessage && !loading && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => {
                void uploadLocalDiaryToCloud()
                  .then(({ pushed }) => {
                    if (pushed > 0) {
                      setRecoverMessage(`Supabase에 ${pushed}개 일기를 올렸어요 (로컬은 그대로).`)
                    }
                  })
                  .catch(() => {})
              }}
              className="text-[11px] text-muted underline decoration-dotted underline-offset-2"
            >
              다른 기기에서도 보기 · Supabase 업로드
            </button>
          </div>
        )}
        </>
        )}
        </div>
      </div>

      {freshCloudTable && (
        <CloudDiaryCoachPanel
          userId={user.id}
          open={coachOpen}
          onClose={() => setCoachOpen(false)}
        />
      )}

      {selectedDateKey && selectedEntry && selectedEntryId && (
        <DiaryDayEditor
          dateKey={selectedDateKey}
          entry={selectedEntry}
          dayEntries={dayEntries}
          tagTree={tagTree}
          getEntry={getEntry}
          onSelectEntry={(entryId) => setSelectedEntryId(entryId)}
          onAddEntry={async () => {
            const created = await createEntry(selectedDateKey)
            setSelectedEntryId(created.id)
          }}
          onDeleteEntry={async (entryId) => {
            if (!window.confirm('Delete this note? This cannot be undone.')) return
            const remaining = dayEntries.filter((e) => e.id !== entryId)
            await deleteEntry(entryId)
            if (remaining.length) {
              setSelectedEntryId(remaining[0].id)
            } else {
              setSelectedDateKey(null)
              setSelectedEntryId(null)
            }
          }}
          onChange={(patch) => {
            void upsertEntry(selectedEntryId, patch)
          }}
          onTagsChange={handleTagsChange}
          onNavigateDate={(nextKey) => {
            const d = parseDateKey(nextKey)
            setViewMonth(d.getFullYear(), d.getMonth())
            void openDay(nextKey)
          }}
          onClose={() => {
            if (selectedEntryId) {
              flushPendingSave(selectedEntryId)
            }
            setSelectedDateKey(null)
            setSelectedEntryId(null)
          }}
        />
      )}
    </div>
  )
}

export function DiaryView(props: DiaryViewProps) {
  const diary = useDiary()
  return (
    <DiaryViewContent {...props} diary={diary} cloudFirst={false} freshCloudTable={false} />
  )
}

/** Fresh cloud diary on planner.diary_v2_entries (legacy Diary tab unchanged). */
export function CloudDiaryView(props: DiaryViewProps) {
  const diary = useDiaryV2()
  return (
    <DiaryViewContent
      {...props}
      diary={diary}
      cloudFirst={true}
      freshCloudTable={true}
    />
  )
}

/** @deprecated Use CloudDiaryView — kept for imports */
export const DiaryV2View = CloudDiaryView
