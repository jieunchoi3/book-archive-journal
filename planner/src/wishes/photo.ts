/** Shrinks a picture to a JPEG that is at most `edge` on its longer side. */
export async function smallPhoto(file: Blob, edge = 1600): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not read the photo')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise((done, fail) =>
      canvas.toBlob(
        (b) => (b ? done(b) : fail(new Error('Could not read the photo'))),
        'image/jpeg',
        0.86,
      ),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
