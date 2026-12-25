import {
  categoryAllowsYoutube,
  normalizeHexColor,
  parseYouTubeId,
  youtubeThumbUrl,
  type TasteCategory,
  type TasteSticker,
} from '../types/taste'

/** The picture of a taste card: photo, colour swatch or video still, else its title. */
export function TastePicture({
  sticker,
  category,
}: {
  sticker: TasteSticker
  category: TasteCategory | undefined
}) {
  const hex = normalizeHexColor(sticker.colorHex)
  if (hex) return <span className="block h-full w-full" style={{ backgroundColor: hex }} />
  const video = categoryAllowsYoutube(category) ? parseYouTubeId(sticker.link) : null
  const src = sticker.imageDataUrl || (video ? youtubeThumbUrl(video) : '')
  if (src)
    return <img src={src} alt="" draggable={false} className="block h-full w-full object-cover" />
  return (
    <span className="flex h-full w-full items-center justify-center bg-[#e8e0d4] p-4 text-center text-[17px] font-semibold leading-snug text-[#3a2010]">
      {sticker.title}
    </span>
  )
}
