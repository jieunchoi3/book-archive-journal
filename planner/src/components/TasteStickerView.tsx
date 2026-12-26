import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Crown,
  ImageIcon,
  ImagePlus,
  Palette,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import { SAVE_FAILED, useTasteStickers, type TasteStickerInput } from '../hooks/useTasteStickers'
import { useTasteBest } from '../hooks/useTasteBest'
import { TasteTournament } from './TasteTournament'
import { ColourPolaroidEditor } from './ColourPolaroidEditor'
import { compressImageSource } from '../lib/diaryImage'
import { handleClipboardImagePaste } from '../lib/clipboardImage'
import { getTodayKey } from '../lib/weekUtils'
import {
  categoryAllowsYoutube,
  hasTasteDate,
  isColourCategory,
  isLightPolaroidStrip,
  normalizeHexColor,
  parseYouTubeId,
  tasteCategoryMeta,
  tasteTagLabel,
  youtubeEmbedUrl,
  youtubeThumbUrl,
  type TasteCategory,
  type TasteSticker,
  type TasteSubcategory,
} from '../types/taste'

/** Browsers block unmuted autoplay until the page gets a real gesture. */
let tasteSoundUnlocked = false

function useTasteSoundUnlock() {
  const [unlocked, setUnlocked] = useState(tasteSoundUnlocked)
  useEffect(() => {
    if (tasteSoundUnlocked) return
    const unlock = () => {
      tasteSoundUnlocked = true
      setUnlocked(true)
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])
  return unlocked
}

function monthTitle(year: number, month: number) {
  return new Date(year, month, 1).toLocaleDateString('en-US', { month: 'long' })
}

function formatPolaroidDate(dateKey: string) {
  if (!hasTasteDate(dateKey)) return ''
  const [y, m, d] = dateKey.split('-')
  if (!y || !m || !d) return dateKey
  return `${y}.${Number(m)}.${Number(d)}`
}

export function TasteStickerView({ initialBestYear }: { initialBestYear?: number }) {
  const taste = useTasteStickers()
  const best = useTasteBest()
  const thisYear = new Date().getFullYear()
  /** Set while the "Best of" page is open. */
  const [bestYear, setBestYear] = useState<number | null>(initialBestYear ?? null)
  const [playing, setPlaying] = useState(false)
  const soundUnlocked = useTasteSoundUnlock()
  const [showAdd, setShowAdd] = useState(false)
  const [selected, setSelected] = useState<TasteSticker | null>(null)
  const [showCategories, setShowCategories] = useState(false)
  const [showBackground, setShowBackground] = useState(false)
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [showBatchCategory, setShowBatchCategory] = useState(false)

  /** A dated card belongs to its own year; an undated one to this year. */
  const pickYear = (s: TasteSticker) =>
    bestYear ?? (hasTasteDate(s.dateKey) ? Number(s.dateKey.slice(0, 4)) : thisYear)
  const bestPicks = bestYear === null ? [] : best.picksFor(bestYear)
  const bestStickers = bestPicks.flatMap((p) => {
    const s = taste.stickers.find((x) => x.id === p.stickerId)
    return s && (taste.kindFilter === 'all' || s.categoryId === taste.kindFilter) ? [s] : []
  })
  const shown = bestYear === null ? taste.visibleStickers : bestStickers
  const crownFor = (id: string): 'overall' | 'category' | undefined => {
    const p = bestPicks.find((x) => x.stickerId === id)
    return p?.overallWinner ? 'overall' : p?.categoryWinner ? 'category' : undefined
  }
  const filterName = taste.categories.find((c) => c.id === taste.kindFilter)?.name

  /** The card from a failed save, so trying again updates it instead of adding a second one. */
  const unsavedId = useRef<string | null>(null)
  const addSession = useRef(0)
  const closeAdd = () => {
    unsavedId.current = null
    addSession.current += 1
    setShowAdd(false)
  }

  const createSticker = async (input: TasteStickerInput) => {
    const session = addSession.current
    const kept = unsavedId.current ? taste.getSticker(unsavedId.current) : undefined
    if (kept) taste.updateSticker(kept.id, input)
    const created = kept ? taste.getSticker(kept.id) : taste.addSticker(input)
    if (!created) throw new Error('Nothing to save')
    unsavedId.current = created.id
    await taste.saveNow(created.id)
    // Closed while saving: leave whatever is open now alone.
    if (session !== addSession.current) return
    closeAdd()
    if (!hasTasteDate(created.dateKey)) {
      taste.setBrowseMode('atlas')
    } else if (taste.browseMode === 'month') {
      const [y, m] = created.dateKey.split('-').map(Number)
      if (y && m) taste.setViewMonth(y, m - 1)
    }
  }

  const exitSelectMode = useCallback(() => {
    setSelectMode(false)
    setSelectedIds(new Set())
    setShowBatchCategory(false)
  }, [])

  const toggleSelectMode = () => {
    if (selectMode) {
      exitSelectMode()
      return
    }
    setSelected(null)
    setShowAdd(false)
    setSelectMode(true)
    setSelectedIds(new Set())
  }

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectAllVisible = () => {
    setSelectedIds(new Set(shown.map((s) => s.id)))
  }

  const selectedCount = selectedIds.size
  const allVisibleSelected =
    shown.length > 0 &&
    shown.every((s) => selectedIds.has(s.id))

  const batchDelete = () => {
    if (!selectedCount) return
    if (!confirm(`Delete ${selectedCount} polaroid${selectedCount === 1 ? '' : 's'}?`)) return
    taste.deleteStickers([...selectedIds])
    exitSelectMode()
  }

  const batchMoveCategory = (categoryId: string, subcategoryId?: string) => {
    taste.updateStickersCategory([...selectedIds], categoryId, subcategoryId)
    setShowBatchCategory(false)
    exitSelectMode()
  }

  const shiftMonth = (delta: number) => {
    if (bestYear !== null) {
      setBestYear(bestYear + delta)
      return
    }
    taste.setBrowseMode('month')
    const d = new Date(taste.year, taste.month + delta, 1)
    taste.setViewMonth(d.getFullYear(), d.getMonth())
  }

  const activeCategoryForAdd =
    taste.kindFilter !== 'all'
      ? taste.categories.find((c) => c.id === taste.kindFilter)
      : null
  const colourAddMode = Boolean(
    activeCategoryForAdd && isColourCategory(activeCategoryForAdd),
  )
  const selectedCategory = selected
    ? tasteCategoryMeta(taste.categories, selected.categoryId)
    : null
  const selectedIsColour = Boolean(selectedCategory && isColourCategory(selectedCategory))

  return (
    <div className={`relative min-h-screen overflow-x-hidden ${selectMode ? 'pb-36' : 'pb-24'}`}>
      <img
        aria-hidden
        key={taste.backgroundUrl.slice(0, 64)}
        src={taste.backgroundUrl}
        alt=""
        className={`pointer-events-none absolute inset-0 h-full w-full ${
          taste.hasCustomBackground ? 'object-cover' : 'object-fill'
        }`}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[#2b1508]/20" />

      <div className="relative z-10 mx-auto w-full max-w-[1800px] px-3 pt-4 sm:px-5 sm:pt-6 lg:px-8 xl:px-10">
        <header className="mb-2 flex items-center justify-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="rounded-full p-2 text-[#fffac0]/90 transition hover:bg-white/10 hover:text-[#fffac0]"
            aria-label={bestYear === null ? 'Previous month' : 'Previous year'}
          >
            <ChevronLeft size={28} strokeWidth={2.25} />
          </button>

          <div className="min-w-0 flex-1 text-center sm:flex-none sm:px-6">
            {bestYear !== null ? (
              <h1 className="taste-month-title text-[40px] leading-[0.95] tracking-[0.05em] text-[#fffac0] drop-shadow-[0_2px_0_rgba(40,20,10,0.45)] sm:text-[50px]">
                <span className="block text-[0.72em]">Best of</span>
                <span className="block">{bestYear}</span>
              </h1>
            ) : taste.browseMode === 'atlas' ? (
              <button
                type="button"
                onClick={() => taste.setBrowseMode('month')}
                className="taste-month-title text-[42px] leading-none tracking-[0.06em] text-[#fffac0] drop-shadow-[0_2px_0_rgba(40,20,10,0.45)] sm:text-[50px]"
              >
                All
              </button>
            ) : (
              <button
                type="button"
                onClick={() => taste.setBrowseMode('month')}
                className="taste-month-title text-[40px] leading-[0.95] tracking-[0.05em] text-[#fffac0] drop-shadow-[0_2px_0_rgba(40,20,10,0.45)] sm:text-[50px]"
              >
                <span className="block">{monthTitle(taste.year, taste.month)}</span>
                <span className="block text-[0.72em] tracking-[0.08em]">{taste.year}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="rounded-full p-2 text-[#fffac0]/90 transition hover:bg-white/10 hover:text-[#fffac0]"
            aria-label={bestYear === null ? 'Next month' : 'Next year'}
          >
            <ChevronRight size={28} strokeWidth={2.25} />
          </button>
        </header>

        <div className="mb-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBestYear(null)
              taste.setBrowseMode('atlas')
            }}
            className={`rounded-full px-4 py-1.5 text-[12px] font-semibold tracking-wide transition ${
              bestYear === null && taste.browseMode === 'atlas'
                ? 'bg-[#fffac0] text-[#3a2010] shadow-sm'
                : 'bg-[#fffde8]/35 text-[#fffac0] ring-1 ring-[#fffac0]/35 hover:bg-[#fffde8]/50'
            }`}
          >
            View all
          </button>
          <button
            type="button"
            aria-pressed={bestYear !== null}
            onClick={() => setBestYear(bestYear === null ? thisYear : null)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1 transition ${
              bestYear !== null
                ? 'bg-[#fffac0] text-[#3a2010] ring-[#fffac0] shadow-sm'
                : 'bg-[#fffde8]/35 text-[#fffac0] ring-[#fffac0]/35 hover:bg-[#fffde8]/50'
            }`}
          >
            <Crown size={13} />
            Best of {bestYear ?? thisYear}
          </button>
          <button
            type="button"
            onClick={() => setShowBackground(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#fffde8]/35 px-3 py-1.5 text-[12px] font-semibold text-[#fffac0] ring-1 ring-[#fffac0]/35 hover:bg-[#fffde8]/50"
          >
            <ImageIcon size={13} />
            Background
          </button>
          <button
            type="button"
            onClick={() => setShowCategories(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#fffde8]/35 px-3 py-1.5 text-[12px] font-semibold text-[#fffac0] ring-1 ring-[#fffac0]/35 hover:bg-[#fffde8]/50"
          >
            <Settings2 size={13} />
            Categories
          </button>
          <button
            type="button"
            onClick={toggleSelectMode}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1 transition ${
              selectMode
                ? 'bg-[#fffac0] text-[#3a2010] ring-[#fffac0] shadow-sm'
                : 'bg-[#fffde8]/35 text-[#fffac0] ring-[#fffac0]/35 hover:bg-[#fffde8]/50'
            }`}
          >
            <CheckSquare size={13} />
            {selectMode ? 'Selecting…' : 'Select'}
          </button>
        </div>

        {(() => {
          const activeCat =
            taste.kindFilter === 'all'
              ? null
              : taste.categories.find((c) => c.id === taste.kindFilter)
          const hasSubs = Boolean(activeCat && activeCat.subcategories.length > 0)
          return (
            <>
              <div
                className={`flex flex-wrap justify-center gap-2 sm:justify-start sm:gap-2.5 ${
                  hasSubs ? 'mb-2' : 'mb-5'
                }`}
              >
                <FilterPill
                  label="All"
                  active={taste.kindFilter === 'all'}
                  onClick={() => taste.setKindFilter('all')}
                />
                {taste.categories.map((cat) => (
                  <FilterPill
                    key={cat.id}
                    label={cat.name}
                    active={taste.kindFilter === cat.id}
                    onClick={() => taste.setKindFilter(cat.id)}
                  />
                ))}
              </div>
              {hasSubs && activeCat ? (
                <div className="mb-5 flex flex-wrap items-center justify-center gap-2 sm:justify-start sm:gap-2">
                  <span className="flex h-8 shrink-0 items-center rounded-lg bg-[#fffde8]/15 px-2 text-[10px] font-semibold uppercase tracking-wide text-[#fffac0]/80 ring-1 ring-[#fffac0]/25">
                    {activeCat.name}
                  </span>
                  <span className="hidden text-[#fffac0]/40 sm:inline" aria-hidden>
                    ›
                  </span>
                  <FilterPill
                    label="All"
                    variant="subcategory"
                    active={taste.subFilter === 'all'}
                    onClick={() => taste.setSubFilter('all')}
                  />
                  {activeCat.subcategories.map((sub) => (
                    <FilterPill
                      key={sub.id}
                      label={sub.name}
                      variant="subcategory"
                      active={taste.subFilter === sub.id}
                      onClick={() => taste.setSubFilter(sub.id)}
                    />
                  ))}
                </div>
              ) : null}
            </>
          )
        })()}

        {taste.cloudEmpty && !taste.loading ? (
          <p className="mb-3 rounded-xl bg-amber-950/50 px-4 py-2.5 text-center text-[12px] leading-relaxed text-amber-100 ring-1 ring-amber-300/30">
            Taste data is syncing to the cloud automatically. Polaroids added on this device will
            appear on your other devices shortly.
          </p>
        ) : null}

        {taste.syncError ? (
          <p className="mb-3 rounded-xl bg-red-950/40 px-4 py-2 text-center text-[12px] text-red-200 ring-1 ring-red-300/30">
            {taste.syncError}
          </p>
        ) : null}

        {best.error ? (
          <p
            role="alert"
            className="mb-3 rounded-xl bg-red-950/60 px-4 py-2 text-center text-[13px] text-red-100"
          >
            {best.error}
          </p>
        ) : null}

        {bestYear !== null && !taste.loading && !selectMode ? (
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            {shown.length >= 2 ? (
              <button
                type="button"
                onClick={() => setPlaying(true)}
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#fffac0] px-7 text-[17px] font-bold text-[#3a2010] shadow-[0_6px_20px_rgba(0,0,0,0.25)] transition active:scale-[0.97]"
              >
                <Crown size={18} fill="currentColor" aria-hidden />
                {filterName ? `${filterName} 왕중왕전` : `${bestYear} 왕중왕전`}
              </button>
            ) : (
              <p className="rounded-full bg-[#2b1508]/75 px-5 py-2.5 text-[15px] text-[#fffac0]">
                {shown.length === 1
                  ? 'Pick one more to start 왕중왕전.'
                  : 'Nothing picked here yet. Tap the crown on a polaroid to add it.'}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setBestYear(null)
                taste.setBrowseMode('atlas')
                setSelected(null)
                setSelectedIds(new Set())
                setSelectMode(true)
              }}
              className="min-h-11 rounded-full bg-[#2b1508]/75 px-5 text-[15px] font-semibold text-[#fffac0]"
            >
              Choose polaroids
            </button>
          </div>
        ) : null}

        {taste.loading ? (
          <p className="py-24 text-center text-sm text-[#fffac0]/80">Loading…</p>
        ) : (
          <>
          {taste.syncing ? (
            <p className="mb-3 text-center text-[12px] text-[#fffac0]/70">
              Syncing from Supabase…
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
            {!selectMode && bestYear === null && (
              <AddPolaroidCard
                delayMs={0}
                colourMode={colourAddMode}
                onClick={() => setShowAdd(true)}
              />
            )}
            {shown.map((sticker, i) => (
              <PolaroidCard
                key={sticker.id}
                sticker={sticker}
                category={tasteCategoryMeta(taste.categories, sticker.categoryId)}
                delayMs={Math.min((i + 1) * 30, 240)}
                soundUnlocked={soundUnlocked}
                selectMode={selectMode}
                selected={selectedIds.has(sticker.id)}
                onToggleSelect={() => toggleSelected(sticker.id)}
                onClick={() => setSelected(sticker)}
                bestYear={pickYear(sticker)}
                picked={best.isPicked(pickYear(sticker), sticker.id)}
                crown={crownFor(sticker.id)}
                onTogglePick={() => best.toggle(pickYear(sticker), sticker.id)}
              />
            ))}
          </div>
          </>
        )}
      </div>

      {showCategories && (
        <CategoryManager
          categories={taste.categories}
          onClose={() => setShowCategories(false)}
          onAdd={(name) => taste.addCategory(name)}
          onRename={(id, name) => taste.renameCategory(id, name)}
          onDelete={(id) => taste.deleteCategory(id)}
          onMoveInto={(sourceId, targetId) => taste.moveCategoryIntoCategory(sourceId, targetId)}
          onAddSub={(categoryId, name) => taste.addSubcategory(categoryId, name)}
          onRenameSub={(categoryId, subId, name) =>
            taste.renameSubcategory(categoryId, subId, name)
          }
          onDeleteSub={(categoryId, subId) => taste.deleteSubcategory(categoryId, subId)}
          onExportBackup={taste.exportBackup}
          onImportBackup={taste.importBackup}
        />
      )}

      {showBackground && (
        <BackgroundEditor
          monthLabel={`${monthTitle(taste.year, taste.month)} ${taste.year}`}
          monthKey={taste.monthKey}
          previewUrl={taste.backgroundUrl}
          hasCustom={taste.hasCustomBackground}
          onClose={() => setShowBackground(false)}
          onSave={(dataUrl) => {
            taste.setMonthBackground(taste.monthKey, dataUrl)
            setShowBackground(false)
          }}
          onReset={() => {
            taste.clearMonthBackground(taste.monthKey)
            setShowBackground(false)
          }}
        />
      )}

      {showAdd && colourAddMode && activeCategoryForAdd && (
        <ColourPolaroidEditor
          mode="create"
          category={activeCategoryForAdd}
          onClose={closeAdd}
          onSave={createSticker}
        />
      )}

      {showAdd && !colourAddMode && (
        <PolaroidEditor
          key={`create-${taste.kindFilter}-${taste.subFilter}`}
          mode="create"
          categories={taste.categories}
          initialCategoryId={
            taste.kindFilter !== 'all' &&
            taste.categories.some((c) => c.id === taste.kindFilter)
              ? taste.kindFilter
              : undefined
          }
          initialSubcategoryId={
            taste.kindFilter !== 'all' &&
            taste.subFilter !== 'all' &&
            taste.categories
              .find((c) => c.id === taste.kindFilter)
              ?.subcategories.some((s) => s.id === taste.subFilter)
              ? taste.subFilter
              : undefined
          }
          onClose={closeAdd}
          onSave={createSticker}
        />
      )}

      {selected && !selectMode && selectedIsColour && selectedCategory && (
        <ColourPolaroidEditor
          mode="edit"
          category={selectedCategory}
          sticker={selected}
          onClose={() => setSelected(null)}
          onSave={async (input) => {
            const { id } = selected
            taste.updateSticker(id, input)
            await taste.saveNow(id)
            setSelected((now) => (now?.id === id ? null : now))
          }}
          onDelete={() => {
            taste.deleteSticker(selected.id)
            setSelected(null)
          }}
        />
      )}

      {selected && !selectMode && !selectedIsColour && (
        <PolaroidEditor
          mode="edit"
          sticker={selected}
          categories={taste.categories}
          onClose={() => setSelected(null)}
          onCategoryChange={(categoryId, subcategoryId) => {
            taste.updateSticker(selected.id, { categoryId, subcategoryId })
            setSelected((prev) =>
              prev
                ? {
                    ...prev,
                    categoryId,
                    subcategoryId: subcategoryId ?? '',
                    accent: tasteCategoryMeta(taste.categories, categoryId).accent,
                  }
                : null,
            )
          }}
          onSave={async (input) => {
            const { id } = selected
            taste.updateSticker(id, input)
            await taste.saveNow(id)
            setSelected((now) => (now?.id === id ? null : now))
          }}
          onDelete={() => {
            taste.deleteSticker(selected.id)
            setSelected(null)
          }}
        />
      )}

      {playing && bestYear !== null && (
        <TasteTournament
          title={filterName ? `Best ${filterName} of ${bestYear}` : `Best of ${bestYear}`}
          items={shown}
          categories={taste.categories}
          onWinner={(winner) =>
            best.setWinner(
              bestYear,
              winner,
              shown,
              taste.kindFilter === 'all' ? 'overall' : 'category',
            )
          }
          onClose={() => setPlaying(false)}
        />
      )}

      {selectMode && (
        <BatchSelectBar
          selectedCount={selectedCount}
          allVisibleSelected={allVisibleSelected}
          onSelectAll={selectAllVisible}
          onClear={() => setSelectedIds(new Set())}
          onBest={() => {
            const chosen = taste.stickers.filter((s) => selectedIds.has(s.id))
            best.addMany(chosen.map((s) => ({ year: pickYear(s), stickerId: s.id })))
            exitSelectMode()
            setBestYear(pickYear(chosen[0]!))
          }}
          onMove={() => setShowBatchCategory(true)}
          onDelete={batchDelete}
          onCancel={exitSelectMode}
        />
      )}

      {showBatchCategory && selectedCount > 0 && (
        <BatchCategorySheet
          categories={taste.categories}
          count={selectedCount}
          onClose={() => setShowBatchCategory(false)}
          onApply={batchMoveCategory}
        />
      )}
    </div>
  )
}

function FilterPill({
  label,
  active,
  onClick,
  variant = 'category',
}: {
  label: string
  active: boolean
  onClick: () => void
  variant?: 'category' | 'subcategory'
}) {
  const isSub = variant === 'subcategory'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`font-semibold tracking-wide transition whitespace-nowrap ${
        isSub
          ? `h-8 rounded-lg px-2.5 text-[11px] sm:h-9 ${
              active
                ? 'bg-[#3a2010] text-[#fffac0] ring-1 ring-[#fffac0]/35'
                : 'bg-transparent text-[#fffde8]/90 ring-1 ring-[#fffac0]/30 hover:bg-[#fffde8]/15'
            }`
          : `h-10 rounded-full px-3.5 text-[12px] sm:h-11 ${
              active
                ? 'bg-[#fffac0] text-[#3a2010] shadow-[0_4px_14px_rgba(0,0,0,0.18)]'
                : 'bg-[#fffde8]/35 text-[#2b2118]/80 ring-1 ring-white/25 backdrop-blur-[2px] hover:bg-[#fffde8]/50'
            }`
      }`}
    >
      {label}
    </button>
  )
}

function BackgroundEditor({
  monthLabel,
  monthKey,
  previewUrl,
  hasCustom,
  onClose,
  onSave,
  onReset,
}: {
  monthLabel: string
  monthKey: string
  previewUrl: string
  hasCustom: boolean
  onClose: () => void
  onSave: (dataUrl: string) => void
  onReset: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [draftUrl, setDraftUrl] = useState(hasCustom ? previewUrl : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const applyFile = useCallback(async (file: File | null) => {
    if (!file) return
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|gif|webp)$/i.test(file.name)) {
      setError('Please paste or choose an image file.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      // Wide scrapbook backgrounds — keep detail but cap size for IndexedDB.
      const compressed = await compressImageSource(file, 2000, 0.82)
      setDraftUrl(compressed)
    } catch {
      setError('Couldn’t read that image. Try another one.')
    } finally {
      setBusy(false)
    }
  }, [])

  const applyImage = useCallback(async (source: File | string) => {
    setBusy(true)
    setError(null)
    try {
      const compressed = await compressImageSource(source, 2000, 0.82)
      setDraftUrl(compressed)
    } catch {
      setError('Couldn’t read that image. Try another one.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      handleClipboardImagePaste(e, (source) => void applyImage(source))
    }
    document.addEventListener('paste', onPaste, true)
    return () => document.removeEventListener('paste', onPaste, true)
  }, [applyImage])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div className="relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[#fffaf0] shadow-2xl sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-black/5 bg-[#fffaf0]/95 px-5 py-4 backdrop-blur">
          <div>
            <h2 className="text-[16px] font-semibold text-[#2b2118]">Month background</h2>
            <p className="text-[12px] text-[#8A7A6A]">
              {monthLabel} · {monthKey}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8A7A6A] hover:bg-black/5"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          <div className="overflow-hidden rounded-2xl ring-1 ring-black/10">
            <img
              src={draftUrl || previewUrl}
              alt=""
              className="aspect-[16/10] w-full object-cover"
            />
          </div>

          <p className="text-[13px] leading-relaxed text-[#5C4E40]">
            Copy any image and paste it here (⌘V), or upload a file. August can keep the default
            stripe — other months can each have their own look.
          </p>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void applyFile(e.target.files?.[0] ?? null)}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#3a2010] px-3 py-2.5 text-[13px] font-semibold text-[#fffac0] disabled:opacity-40"
            >
              <ImagePlus size={15} />
              {busy ? 'Working…' : 'Upload image'}
            </button>
            {hasCustom || draftUrl ? (
              <button
                type="button"
                onClick={onReset}
                className="rounded-xl bg-[#f0e6d4] px-3 py-2.5 text-[13px] font-semibold text-[#3a2010]"
              >
                Use default stripe
              </button>
            ) : null}
          </div>

          {error && <p className="text-[12px] text-[#FF3B30]">{error}</p>}

          <button
            type="button"
            disabled={busy || !draftUrl}
            onClick={() => {
              if (draftUrl) onSave(draftUrl)
            }}
            className="w-full rounded-2xl bg-[#3a2010] py-3 text-[14px] font-semibold text-[#fffac0] disabled:opacity-40"
          >
            Save background for this month
          </button>
        </div>
      </div>
    </div>
  )
}

function CategoryManager({
  categories,
  onClose,
  onAdd,
  onRename,
  onDelete,
  onMoveInto,
  onAddSub,
  onRenameSub,
  onDeleteSub,
  onExportBackup,
  onImportBackup,
}: {
  categories: TasteCategory[]
  onClose: () => void
  onAdd: (name: string) => TasteCategory | null
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
  onMoveInto: (sourceId: string, targetId: string) => boolean
  onAddSub: (categoryId: string, name: string) => TasteSubcategory | null
  onRenameSub: (categoryId: string, subcategoryId: string, name: string) => void
  onDeleteSub: (categoryId: string, subcategoryId: string) => void
  onExportBackup: () => void
  onImportBackup: (file: File) => Promise<boolean>
}) {
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [subDraftByCat, setSubDraftByCat] = useState<Record<string, string>>({})
  const [editingSubKey, setEditingSubKey] = useState<string | null>(null)
  const [editingSubName, setEditingSubName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const importRef = useRef<HTMLInputElement>(null)

  const add = () => {
    const created = onAdd(draft)
    if (!created) {
      setError(draft.trim() ? 'That name is already used.' : 'Enter a category name.')
      return
    }
    setDraft('')
    setError(null)
  }

  const addSub = (categoryId: string) => {
    const name = subDraftByCat[categoryId] ?? ''
    const created = onAddSub(categoryId, name)
    if (!created) {
      setError(name.trim() ? 'That subcategory name is already used.' : 'Enter a subcategory name.')
      return
    }
    setSubDraftByCat((prev) => ({ ...prev, [categoryId]: '' }))
    setError(null)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div className="relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[#fffaf0] shadow-2xl sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-black/5 bg-[#fffaf0]/95 px-5 py-4 backdrop-blur">
          <h2 className="text-[16px] font-semibold text-[#2b2118]">Categories</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8A7A6A] hover:bg-black/5"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-5">
          <p className="text-[12px] text-[#8A7A6A]">
            Add subcategories under a category (e.g. Place → cafe, park) to use them as filters.
            Move a category into another to nest it — all polaroids in it move too.
          </p>
          <ul className="space-y-3">
            {categories.map((cat) => (
              <li
                key={cat.id}
                className="rounded-2xl bg-white px-3 py-2.5 ring-1 ring-black/5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: cat.accent }}
                  />
                  {editingId === cat.id ? (
                    <>
                      <input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-black/10 px-2 py-1.5 text-[13px] outline-none focus:border-[#3a2010]/30"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            onRename(cat.id, editingName)
                            setEditingId(null)
                          }
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onRename(cat.id, editingName)
                          setEditingId(null)
                        }}
                        className="rounded-lg p-1.5 text-[#34C759] hover:bg-[#34C759]/10"
                        aria-label="Save name"
                      >
                        <Check size={16} />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[#2b2118]">
                        {cat.name}
                        {categoryAllowsYoutube(cat) ? (
                          <span className="ml-1.5 text-[10px] font-normal text-[#8A7A6A]">
                            · YouTube
                          </span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cat.id)
                          setEditingName(cat.name)
                        }}
                        className="rounded-lg p-1.5 text-[#8A7A6A] hover:bg-black/5"
                        aria-label={`Rename ${cat.name}`}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={categories.length <= 1}
                        onClick={() => {
                          if (
                            confirm(
                              `Delete “${cat.name}”? Polaroids in it move to another category.`,
                            )
                          ) {
                            onDelete(cat.id)
                          }
                        }}
                        className="rounded-lg p-1.5 text-[#C44] hover:bg-[#C44]/10 disabled:opacity-30"
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>

                {editingId !== cat.id && categories.length > 1 ? (
                  <div className="mt-2 flex items-center gap-1.5 border-t border-black/5 pt-2">
                    <label htmlFor={`move-${cat.id}`} className="shrink-0 text-[11px] text-[#8A7A6A]">
                      Move into
                    </label>
                    <select
                      id={`move-${cat.id}`}
                      defaultValue=""
                      onChange={(e) => {
                        const targetId = e.target.value
                        e.target.value = ''
                        if (!targetId) return
                        const targetName =
                          categories.find((c) => c.id === targetId)?.name ?? 'that category'
                        if (
                          !confirm(
                            `Move “${cat.name}” into “${targetName}”? It becomes a subcategory and all polaroids move with it.`,
                          )
                        ) {
                          return
                        }
                        const ok = onMoveInto(cat.id, targetId)
                        if (!ok) setError('Could not move that category.')
                        else setError(null)
                      }}
                      className="min-w-0 flex-1 rounded-lg border border-black/10 bg-[#fffaf0] px-2 py-1 text-[12px] text-[#3a2010] outline-none focus:border-[#3a2010]/30"
                    >
                      <option value="">Choose category…</option>
                      {categories
                        .filter((c) => c.id !== cat.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </div>
                ) : null}

                <ul className="mt-2 space-y-1.5 border-t border-black/5 pt-2">
                  {cat.subcategories.map((sub) => {
                    const subKey = `${cat.id}:${sub.id}`
                    return (
                      <li key={sub.id} className="flex items-center gap-1.5 pl-5">
                        <span className="text-[10px] text-[#C7C7CC]">↳</span>
                        {editingSubKey === subKey ? (
                          <>
                            <input
                              value={editingSubName}
                              onChange={(e) => setEditingSubName(e.target.value)}
                              className="min-w-0 flex-1 rounded-lg border border-black/10 px-2 py-1 text-[12px] outline-none focus:border-[#3a2010]/30"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  onRenameSub(cat.id, sub.id, editingSubName)
                                  setEditingSubKey(null)
                                }
                                if (e.key === 'Escape') setEditingSubKey(null)
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onRenameSub(cat.id, sub.id, editingSubName)
                                setEditingSubKey(null)
                              }}
                              className="rounded-lg p-1 text-[#34C759] hover:bg-[#34C759]/10"
                              aria-label="Save subcategory"
                            >
                              <Check size={14} />
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="min-w-0 flex-1 truncate text-[12px] text-[#3a2010]">
                              {sub.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubKey(subKey)
                                setEditingSubName(sub.name)
                              }}
                              className="rounded-lg p-1 text-[#8A7A6A] hover:bg-black/5"
                              aria-label={`Rename ${sub.name}`}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Delete subcategory “${sub.name}”?`)) {
                                  onDeleteSub(cat.id, sub.id)
                                }
                              }}
                              className="rounded-lg p-1 text-[#C44] hover:bg-[#C44]/10"
                              aria-label={`Delete ${sub.name}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </li>
                    )
                  })}
                  <li className="flex gap-1.5 pl-5 pt-0.5">
                    <input
                      value={subDraftByCat[cat.id] ?? ''}
                      onChange={(e) => {
                        setSubDraftByCat((prev) => ({ ...prev, [cat.id]: e.target.value }))
                        setError(null)
                      }}
                      placeholder="Add subcategory…"
                      className="min-w-0 flex-1 rounded-lg border border-black/10 bg-[#fffaf0] px-2 py-1.5 text-[12px] outline-none focus:border-[#3a2010]/30"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') addSub(cat.id)
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => addSub(cat.id)}
                      className="inline-flex items-center rounded-lg bg-[#3a2010]/90 px-2 py-1.5 text-[11px] font-semibold text-[#fffac0]"
                    >
                      <Plus size={13} />
                    </button>
                  </li>
                </ul>
              </li>
            ))}
          </ul>

          <div className="flex gap-2 pt-1">
            <input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                setError(null)
              }}
              placeholder="New category name"
              className="min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#3a2010]/30"
              onKeyDown={(e) => {
                if (e.key === 'Enter') add()
              }}
            />
            <button
              type="button"
              onClick={add}
              className="inline-flex items-center gap-1 rounded-xl bg-[#3a2010] px-3 py-2.5 text-[13px] font-semibold text-[#fffac0]"
            >
              <Plus size={15} />
              Add
            </button>
          </div>
          {error && <p className="text-[12px] text-[#FF3B30]">{error}</p>}

          <div className="mt-4 border-t border-black/5 pt-4">
            <p className="mb-2 text-[11px] font-medium text-[#8A7A6A]">Backup (categories + polaroid text)</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="rounded-xl bg-[#f0e6d4] px-3 py-2 text-[12px] font-semibold text-[#3a2010] hover:bg-[#e8dcc8]"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="rounded-xl bg-[#f0e6d4] px-3 py-2 text-[12px] font-semibold text-[#3a2010] hover:bg-[#e8dcc8]"
              >
                Import JSON
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  const ok = await onImportBackup(file)
                  setError(ok ? null : 'Could not read backup file.')
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function PolaroidCard({
  sticker,
  category,
  delayMs,
  soundUnlocked,
  selectMode = false,
  selected = false,
  onToggleSelect,
  onClick,
  bestYear,
  picked,
  crown,
  onTogglePick,
}: {
  sticker: TasteSticker
  category: TasteCategory
  delayMs: number
  soundUnlocked: boolean
  selectMode?: boolean
  selected?: boolean
  onToggleSelect?: () => void
  onClick: () => void
  bestYear: number
  picked: boolean
  crown?: 'overall' | 'category'
  onTogglePick: () => void
}) {
  const strip = sticker.stripColor || '#fffac0'
  const lightFrame = isLightPolaroidStrip(strip)
  const titleColor = lightFrame ? '#000' : '#fffac0'
  const noteColor = lightFrame ? 'rgba(53,42,42,0.62)' : 'rgba(255,250,192,0.7)'
  const dateColor = lightFrame ? 'rgba(112,105,105,0.79)' : 'rgba(255,250,192,0.55)'
  const youtubeId = !selectMode && !sticker.colorHex && categoryAllowsYoutube(category)
    ? parseYouTubeId(sticker.link)
    : null
  const swatchHex = normalizeHexColor(sticker.colorHex)
  const coverSrc =
    !swatchHex && (sticker.imageDataUrl || (youtubeId ? youtubeThumbUrl(youtubeId) : ''))
  const [imgFailed, setImgFailed] = useState(false)
  const [hovering, setHovering] = useState(false)
  const playOnHover = Boolean(youtubeId && hovering)

  useEffect(() => {
    setImgFailed(false)
  }, [coverSrc])

  const handleActivate = () => {
    if (selectMode) onToggleSelect?.()
    else onClick()
  }

  return (
    <div style={{ animation: `taste-pop 420ms ease-out ${delayMs}ms both` }}>
      <div
        className={`group relative w-full text-left transition-transform duration-200 ${
          selectMode ? 'cursor-pointer' : 'hover:-translate-y-1.5'
        }`}
        style={{ transform: `rotate(${selectMode ? 0 : sticker.tilt}deg)` }}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
      >
        {!selectMode && (
          <button
            type="button"
            aria-pressed={picked}
            aria-label={`Best of ${bestYear}: ${sticker.title}`}
            title={picked ? `Remove from Best of ${bestYear}` : `Add to Best of ${bestYear}`}
            onClick={onTogglePick}
            className={`absolute right-1 top-1 z-20 flex h-11 w-11 items-center justify-center transition-opacity focus-visible:opacity-100 ${
              picked ? '' : 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100'
            }`}
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full shadow-md ${
                crown === 'overall'
                  ? 'bg-[#3a2010] text-[#ffd60a]'
                  : picked
                    ? 'bg-[#fffac0] text-[#3a2010]'
                    : 'bg-black/55 text-white'
              }`}
            >
              <Crown size={16} fill={crown ? 'currentColor' : 'none'} aria-hidden />
            </span>
          </button>
        )}
        <div
          role="button"
          tabIndex={0}
          onClick={handleActivate}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handleActivate()
            }
          }}
          className={`flex aspect-[293/425] flex-col gap-2.5 overflow-hidden p-2.5 ring-1 transition-[box-shadow,ring-color] duration-200 [box-shadow:0_1px_2px_rgba(20,10,0,0.18),0_8px_16px_-4px_rgba(20,10,0,0.35),0_22px_40px_-12px_rgba(20,10,0,0.45)] ${
            selected
              ? 'ring-2 ring-[#fffac0] ring-offset-2 ring-offset-[#2b1508]/40'
              : 'ring-black/15 group-hover:[box-shadow:0_2px_4px_rgba(20,10,0,0.2),0_14px_28px_-6px_rgba(20,10,0,0.4),0_36px_56px_-16px_rgba(20,10,0,0.5)]'
          }`}
          style={{ backgroundColor: strip }}
        >
          {selectMode && (
            <span
              className={`absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full shadow-sm ${
                selected
                  ? 'bg-[#fffac0] text-[#3a2010]'
                  : 'bg-white/90 text-transparent ring-1 ring-black/20'
              }`}
              aria-hidden
            >
              <Check size={14} strokeWidth={3} />
            </span>
          )}

          <div className="relative min-h-0 flex-[1.15] overflow-hidden bg-white">
            {swatchHex ? (
              <div className="h-full w-full" style={{ backgroundColor: swatchHex }} />
            ) : coverSrc && !imgFailed ? (
              <img
                src={coverSrc}
                alt=""
                className={`h-full w-full object-cover transition-opacity ${
                  playOnHover ? 'opacity-0' : 'opacity-100'
                }`}
                draggable={false}
                onError={() => setImgFailed(true)}
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[#C7C7CC]">
                <ImagePlus size={22} />
              </div>
            )}

            {playOnHover && youtubeId && (
              <iframe
                key={`${youtubeId}-${soundUnlocked ? 'loud' : 'soft'}`}
                title={sticker.title}
                src={youtubeEmbedUrl(youtubeId, {
                  autoplay: true,
                  mute: !soundUnlocked,
                })}
                className="absolute inset-0 h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}

            {youtubeId && !playOnHover && (
              <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
                <Volume2 size={11} />
                Hover to play
              </span>
            )}
          </div>

          <div className="relative flex min-h-[5.5rem] flex-col px-0.5 pb-1 pt-0.5 text-left">
            <div>
              <p
                className="line-clamp-2 text-[12px] font-medium leading-snug"
                style={{ color: titleColor }}
              >
                {sticker.title}
              </p>
              {sticker.subtitle ? (
                <p
                  className="mt-0.5 line-clamp-2 text-[12px] font-medium leading-snug"
                  style={{ color: titleColor }}
                >
                  {sticker.subtitle}
                </p>
              ) : null}
            </div>
            {sticker.note ? (
              <p className="mt-1 line-clamp-3 text-[12px] leading-snug" style={{ color: noteColor }}>
                {sticker.note}
              </p>
            ) : null}
            <div className="mt-auto flex items-end justify-between gap-2 pt-2">
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={
                  lightFrame
                    ? { backgroundColor: 'rgba(255,255,255,0.95)', color: '#3a2010' }
                    : { backgroundColor: 'rgba(255,250,192,0.2)', color: '#fffac0' }
                }
              >
                {tasteTagLabel(category, sticker.subcategoryId)}
              </span>
              {hasTasteDate(sticker.dateKey) ? (
                <p className="text-right text-[10px] tabular-nums" style={{ color: dateColor }}>
                  {formatPolaroidDate(sticker.dateKey)}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function BatchSelectBar({
  selectedCount,
  allVisibleSelected,
  onSelectAll,
  onClear,
  onBest,
  onMove,
  onDelete,
  onCancel,
}: {
  selectedCount: number
  allVisibleSelected: boolean
  onSelectAll: () => void
  onClear: () => void
  onBest: () => void
  onMove: () => void
  onDelete: () => void
  onCancel: () => void
}) {
  return (
    <div className="fixed inset-x-0 bottom-[4.5rem] z-40 px-4 sm:bottom-[5rem] sm:px-6">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center gap-2 rounded-2xl border border-[#fffac0]/25 bg-[#2b1508]/92 px-3 py-3 shadow-xl backdrop-blur-md sm:gap-3 sm:px-4">
        <p className="min-w-[5.5rem] text-[12px] font-semibold text-[#fffac0]">
          {selectedCount > 0 ? `${selectedCount} selected` : 'Tap to select'}
        </p>
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={allVisibleSelected ? onClear : onSelectAll}
            className="rounded-full bg-[#fffde8]/15 px-3 py-1.5 text-[11px] font-semibold text-[#fffac0] ring-1 ring-[#fffac0]/25 hover:bg-[#fffde8]/25"
          >
            {allVisibleSelected ? 'Clear all' : 'Select all'}
          </button>
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={onBest}
            className="inline-flex items-center gap-1 rounded-full bg-[#fffac0] px-3 py-1.5 text-[11px] font-semibold text-[#3a2010] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Crown size={12} />
            Add to Best
          </button>
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={onMove}
            className="rounded-full bg-[#fffde8]/15 px-3 py-1.5 text-[11px] font-semibold text-[#fffac0] ring-1 ring-[#fffac0]/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Move category
          </button>
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={onDelete}
            className="inline-flex items-center gap-1 rounded-full bg-[#ff453a]/90 px-3 py-1.5 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={12} />
            Delete
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#fffac0]/80 hover:text-[#fffac0]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

function BatchCategorySheet({
  categories,
  count,
  onClose,
  onApply,
}: {
  categories: TasteCategory[]
  count: number
  onClose: () => void
  onApply: (categoryId: string, subcategoryId?: string) => void
}) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '')
  const activeCategory = tasteCategoryMeta(categories, categoryId)
  const [subcategoryId, setSubcategoryId] = useState('')

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center">
      <div className="w-full max-w-md rounded-t-2xl bg-[#fffde8] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#3a2010]/10 px-4 py-3">
          <h2 className="text-[15px] font-semibold text-[#3a2010]">
            Move {count} polaroid{count === 1 ? '' : 's'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8A7A6A] hover:bg-black/5"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 px-4 py-4">
          <div>
            <span className="mb-1.5 block text-[11px] font-medium text-[#8A7A6A]">Category</span>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryId(cat.id)
                    setSubcategoryId('')
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    categoryId === cat.id
                      ? 'bg-[#3a2010] text-[#fffac0]'
                      : 'bg-[#f0e6d4] text-[#3a2010] hover:bg-[#e8dcc8]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {activeCategory.subcategories.length > 0 ? (
            <div>
              <span className="mb-1.5 block text-[11px] font-medium text-[#8A7A6A]">
                Subcategory
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSubcategoryId('')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    !subcategoryId
                      ? 'bg-[#3a2010] text-[#fffac0]'
                      : 'bg-[#f0e6d4] text-[#3a2010] hover:bg-[#e8dcc8]'
                  }`}
                >
                  None
                </button>
                {activeCategory.subcategories.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSubcategoryId(sub.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      subcategoryId === sub.id
                        ? 'bg-[#3a2010] text-[#fffac0]'
                        : 'bg-[#f0e6d4] text-[#3a2010] hover:bg-[#e8dcc8]'
                    }`}
                  >
                    {sub.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => onApply(categoryId, subcategoryId || undefined)}
            className="w-full rounded-xl bg-[#3a2010] py-2.5 text-[13px] font-semibold text-[#fffac0]"
          >
            Apply to {count} polaroid{count === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  )
}

function AddPolaroidCard({
  delayMs,
  onClick,
  colourMode = false,
}: {
  delayMs: number
  onClick: () => void
  colourMode?: boolean
}) {
  return (
    <div style={{ animation: `taste-pop 420ms ease-out ${delayMs}ms both` }}>
      <button
        type="button"
        onClick={onClick}
        aria-label={colourMode ? 'Add colour' : 'Add polaroid'}
        className="group w-full text-left transition-transform duration-200 hover:-translate-y-1.5"
      >
        <div
          className="flex aspect-[293/425] flex-col gap-2.5 overflow-hidden p-2.5 ring-1 ring-black/15 transition-[box-shadow] duration-200 [box-shadow:0_1px_2px_rgba(20,10,0,0.18),0_8px_16px_-4px_rgba(20,10,0,0.35),0_22px_40px_-12px_rgba(20,10,0,0.45)] group-hover:[box-shadow:0_2px_4px_rgba(20,10,0,0.2),0_14px_28px_-6px_rgba(20,10,0,0.4),0_36px_56px_-16px_rgba(20,10,0,0.5)]"
          style={{ backgroundColor: '#4a3428' }}
        >
          <div className="relative min-h-0 flex-[1.15] overflow-hidden bg-white">
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#d8d8d8] text-[#2b2118] transition group-hover:bg-[#cfcfcf] sm:h-12 sm:w-12">
                {colourMode ? <Palette size={22} strokeWidth={2.25} /> : <Plus size={22} strokeWidth={2.25} />}
              </span>
            </span>
          </div>
          <div className="relative min-h-[5.5rem] px-0.5 pb-1 pt-0.5" aria-hidden />
        </div>
      </button>
    </div>
  )
}

function PolaroidEditor({
  mode,
  sticker,
  categories,
  initialCategoryId,
  initialSubcategoryId,
  onClose,
  onSave,
  onCategoryChange,
  onDelete,
}: {
  mode: 'create' | 'edit'
  sticker?: TasteSticker
  categories: TasteCategory[]
  /** Prefill category when adding from a filtered category view. */
  initialCategoryId?: string
  /** Prefill subcategory when adding from a subcategory filter. */
  initialSubcategoryId?: string
  onClose: () => void
  onSave: (input: {
    categoryId: string
    subcategoryId?: string
    title: string
    subtitle?: string
    note?: string
    link?: string
    dateKey?: string
    imageDataUrl?: string
  }) => void | Promise<void>
  /** Edit mode: persist category/subcategory immediately on pill tap. */
  onCategoryChange?: (categoryId: string, subcategoryId?: string) => void
  onDelete?: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)

  const resolveCategoryId = () => {
    if (sticker?.categoryId && categories.some((c) => c.id === sticker.categoryId)) {
      return sticker.categoryId
    }
    if (
      initialCategoryId &&
      categories.some((c) => c.id === initialCategoryId)
    ) {
      return initialCategoryId
    }
    return categories[0]?.id ?? 'other'
  }

  const resolveSubcategoryId = (catId: string) => {
    const cat = categories.find((c) => c.id === catId)
    if (!cat) return ''
    if (
      sticker?.categoryId === catId &&
      sticker.subcategoryId &&
      cat.subcategories.some((s) => s.id === sticker.subcategoryId)
    ) {
      return sticker.subcategoryId
    }
    if (
      initialSubcategoryId &&
      cat.subcategories.some((s) => s.id === initialSubcategoryId)
    ) {
      return initialSubcategoryId
    }
    return ''
  }

  const [categoryId, setCategoryId] = useState(resolveCategoryId)
  const [subcategoryId, setSubcategoryId] = useState(() =>
    resolveSubcategoryId(resolveCategoryId()),
  )
  const [title, setTitle] = useState(sticker?.title ?? '')
  const [subtitle, setSubtitle] = useState(sticker?.subtitle ?? '')
  const [note, setNote] = useState(sticker?.note ?? '')
  const [link, setLink] = useState(sticker?.link ?? '')
  const [dateKey, setDateKey] = useState(sticker?.dateKey ?? getTodayKey())
  const [noDate, setNoDate] = useState(() =>
    sticker ? !hasTasteDate(sticker.dateKey) : false,
  )
  const [imageDataUrl, setImageDataUrl] = useState(sticker?.imageDataUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [titleMissing, setTitleMissing] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  // Keep create-form category in sync with the filter tab the user added from.
  useEffect(() => {
    if (mode !== 'create' || !initialCategoryId) return
    if (categories.some((c) => c.id === initialCategoryId)) {
      setCategoryId(initialCategoryId)
      setSubcategoryId(resolveSubcategoryId(initialCategoryId))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when filter context changes
  }, [mode, initialCategoryId, initialSubcategoryId, categories])

  const activeCategory = tasteCategoryMeta(categories, categoryId)
  const youtubeEnabled = categoryAllowsYoutube(activeCategory)
  const subs = activeCategory.subcategories

  const applyCategoryChange = (nextCategoryId: string, nextSubcategoryId: string) => {
    setCategoryId(nextCategoryId)
    setSubcategoryId(nextSubcategoryId)
    if (mode === 'edit') {
      onCategoryChange?.(nextCategoryId, nextSubcategoryId || undefined)
    }
  }

  const onPickFile = useCallback(async (file: File | null) => {
    if (!file) return
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|gif|webp)$/i.test(file.name)) {
      setError('Please choose an image file.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const compressed = await compressImageSource(file, 1200, 0.86)
      setImageDataUrl(compressed)
    } catch {
      setError('Couldn’t read that photo. Try another file.')
    } finally {
      setBusy(false)
    }
  }, [])

  const applyImage = useCallback(async (source: File | string) => {
    setBusy(true)
    setError(null)
    try {
      const compressed = await compressImageSource(source, 1200, 0.86)
      setImageDataUrl(compressed)
    } catch {
      setError('Couldn’t read that photo. Try another file.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      handleClipboardImagePaste(e, (source) => void applyImage(source))
    }
    document.addEventListener('paste', onPaste, true)
    return () => document.removeEventListener('paste', onPaste, true)
  }, [applyImage])

  const submit = async () => {
    setError(null)
    if (!title.trim()) {
      setTitleMissing(true)
      titleRef.current?.focus({ preventScroll: true })
      titleRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    const trimmedLink = link.trim()
    if (youtubeEnabled && trimmedLink && !parseYouTubeId(trimmedLink)) {
      setError('Paste a valid YouTube link (or leave it blank).')
      return
    }
    if (youtubeEnabled && !imageDataUrl && !parseYouTubeId(trimmedLink)) {
      setError('Add a photo or a YouTube link.')
      return
    }
    if (!youtubeEnabled && !imageDataUrl) {
      setError('Add a photo.')
      return
    }
    setBusy(true)
    try {
      await onSave({
        categoryId,
        subcategoryId,
        title,
        subtitle,
        note,
        link: youtubeEnabled ? trimmedLink : '',
        dateKey: noDate ? '' : dateKey,
        imageDataUrl,
      })
    } catch {
      setError(SAVE_FAILED)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div className="relative z-10 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[#fffaf0] shadow-2xl sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-black/5 bg-[#fffaf0]/95 px-5 py-4 backdrop-blur">
          <h2 className="text-[16px] font-semibold text-[#2b2118]">
            {mode === 'create' ? 'New polaroid' : 'Edit polaroid'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8A7A6A] hover:bg-black/5"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          <div className="mx-auto w-full max-w-[240px] rotate-[-1.5deg]">
            <div
              className="p-2.5 pb-0 shadow-[0_12px_30px_-14px_rgba(0,0,0,0.45)] ring-1 ring-black/15"
              style={{ backgroundColor: '#fffac0' }}
            >
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onPaste={(e) => {
                  handleClipboardImagePaste(e.nativeEvent, (source) => void applyImage(source))
                }}
                disabled={busy}
                className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-white disabled:opacity-60"
              >
                {imageDataUrl ? (
                  <img
                    src={imageDataUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    draggable={false}
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-[#8A7A6A]">
                    <ImagePlus size={28} />
                    <span className="text-[12px] font-medium">Upload photo</span>
                    <span className="text-[10px] text-[#8A7A6A]/80">or paste (⌘V)</span>
                  </div>
                )}
                {imageDataUrl && (
                  <span className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-1 text-[10px] font-medium text-white">
                    Change
                  </span>
                )}
              </button>
              <div className="px-0.5 py-3">
                <p className="truncate text-[12px] font-medium text-black">
                  {title.trim() || 'Title…'}
                </p>
                <p className="truncate text-[11px] text-black/50">
                  {note.trim() || tasteTagLabel(activeCategory, subcategoryId)}
                </p>
              </div>
            </div>
            <p className="mt-2 text-center text-[10px] text-[#8A7A6A]">
              Tip: copy an image and paste it here
            </p>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void onPickFile(e.target.files?.[0] ?? null)}
          />

          <div>
            <span className="mb-1.5 block text-[11px] font-medium text-[#8A7A6A]">
              Category{mode === 'edit' ? ' · saves instantly' : ''}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => {
                    const nextSub = k.subcategories.some((s) => s.id === subcategoryId)
                      ? subcategoryId
                      : ''
                    applyCategoryChange(k.id, nextSub)
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    categoryId === k.id
                      ? 'bg-[#3a2010] text-[#fffac0]'
                      : 'bg-[#f0e6d4] text-[#3a2010] hover:bg-[#e8dcc8]'
                  }`}
                >
                  {k.name}
                </button>
              ))}
            </div>
          </div>

          {subs.length > 0 && (
            <div>
              <span className="mb-1.5 block text-[11px] font-medium text-[#8A7A6A]">
                Subcategory (optional)
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyCategoryChange(categoryId, '')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    !subcategoryId
                      ? 'bg-[#3a2010] text-[#fffac0]'
                      : 'bg-[#f0e6d4] text-[#3a2010] hover:bg-[#e8dcc8]'
                  }`}
                >
                  None
                </button>
                {subs.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => applyCategoryChange(categoryId, s.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      subcategoryId === s.id
                        ? 'bg-[#3a2010] text-[#fffac0]'
                        : 'bg-[#f0e6d4] text-[#3a2010] hover:bg-[#e8dcc8]'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <Field label="Title (required)">
              <input
                ref={titleRef}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  if (e.target.value.trim()) setTitleMissing(false)
                }}
                placeholder="e.g. Doja Cat — Woman"
                aria-required
                aria-invalid={titleMissing}
                aria-describedby={titleMissing ? 'taste-title-error' : undefined}
                className={`w-full rounded-xl border bg-white px-3 py-2.5 text-[14px] outline-none ${
                  titleMissing ? 'border-[#D70015]' : 'border-black/10 focus:border-[#3a2010]/30'
                }`}
                autoFocus
              />
            </Field>
            {titleMissing && (
              <p id="taste-title-error" role="alert" className="mt-1.5 text-[13px] text-[#D70015]">
                제목을 입력해줘
              </p>
            )}
          </div>

          <Field label="Subtitle (optional)">
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Artist, director, neighborhood…"
              className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#3a2010]/30"
            />
          </Field>

          <Field label="Note (optional)">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why it stuck with you"
              className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#3a2010]/30"
            />
          </Field>

          {youtubeEnabled && (
            <Field label="YouTube link">
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=…"
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#3a2010]/30"
              />
              <p className="mt-1 text-[11px] text-[#8A7A6A]">
                Hover the polaroid to play. Click anywhere once on the page first so sound can unmute.
              </p>
            </Field>
          )}

          <div>
            <span className="mb-1.5 block text-[11px] font-medium text-[#8A7A6A]">
              Date (optional)
            </span>
            <input
              type="date"
              value={noDate ? '' : dateKey}
              disabled={noDate}
              onChange={(e) => {
                setNoDate(false)
                setDateKey(e.target.value)
              }}
              className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#3a2010]/30 disabled:bg-[#f0e6d4]/60 disabled:text-[#8A7A6A]"
            />
            <label className="mt-2 flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={noDate}
                onChange={(e) => {
                  const next = e.target.checked
                  setNoDate(next)
                  if (!next && !hasTasteDate(dateKey)) setDateKey(getTodayKey())
                }}
                className="mt-0.5 h-3.5 w-3.5 accent-[#3a2010]"
              />
              <span className="text-[12px] leading-snug text-[#5c4a3a]">
                No date — only show in <span className="font-semibold">View all</span>
              </span>
            </label>
          </div>

          {error && (
            <p role="alert" className="text-[13px] leading-snug text-[#D70015]">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className="w-full rounded-2xl bg-[#3a2010] py-3 text-[14px] font-semibold text-[#fffac0] disabled:opacity-40"
          >
            {busy ? 'Saving…' : mode === 'create' ? 'Save polaroid' : 'Save changes'}
          </button>

          {mode === 'edit' && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex w-full items-center justify-center gap-1.5 py-2 text-[12px] font-medium text-[#C44]"
            >
              <Trash2 size={14} />
              Delete polaroid
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-[#8A7A6A]">{label}</span>
      {children}
    </label>
  )
}
