const DEFAULT_MAX_BYTES = 850 * 1024
const DEFAULT_MAX_DIMENSION = 2400

function replaceExtension(filename, newExt) {
  const base = (filename || 'product-photo').replace(/\.[^.]+$/, '')
  return `${base}.${newExt}`
}

function loadHtmlImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl)
      reject(err)
    }
    img.src = objectUrl
  })
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

/**
 * Resize and compress oversized product images client-side so standard phone photos
 * stay comfortably under upstream reverse-proxy body limits (e.g. Nginx 1 MB default).
 * Small files, animated GIFs, or non-browser environments pass through unchanged.
 */
export async function compressProductImage(
  file,
  { maxBytes = DEFAULT_MAX_BYTES, maxDimension = DEFAULT_MAX_DIMENSION } = {},
) {
  if (!file || file.size <= maxBytes) return file
  if (file.type === 'image/gif' || /\.gif$/i.test(file.name || '')) return file
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return file
  }

  let bitmap = null
  try {
    const source =
      typeof createImageBitmap === 'function' ? (bitmap = await createImageBitmap(file)) : await loadHtmlImage(file)

    const srcWidth = source.width || source.naturalWidth
    const srcHeight = source.height || source.naturalHeight
    if (!srcWidth || !srcHeight) return file

    let scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight))
    const passQualities = [
      [0.92, 0.85, 0.75],
      [0.85, 0.74, 0.62],
      [0.74, 0.6, 0.48],
    ]
    const outputType = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
    const ext = outputType === 'image/webp' ? 'webp' : 'jpg'

    for (let pass = 0; pass < passQualities.length; pass += 1) {
      const width = Math.max(1, Math.round(srcWidth * scale))
      const height = Math.max(1, Math.round(srcHeight * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height

      const ctx = canvas.getContext('2d')
      if (!ctx) return file

      if (outputType === 'image/jpeg') {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, width, height)
      }
      ctx.drawImage(source, 0, 0, width, height)

      for (const quality of passQualities[pass]) {
        const blob = await canvasToBlob(canvas, outputType, quality)
        if (blob && blob.size <= maxBytes) {
          return new File([blob], replaceExtension(file.name, ext), {
            type: outputType,
            lastModified: file.lastModified || Date.now(),
          })
        }
      }

      // Reduce dimensions further if quality steps alone were not enough.
      scale *= 0.7
    }

    return file
  } catch {
    return file
  } finally {
    bitmap?.close?.()
  }
}

/**
 * Converts low-level network/CORS `Failed to fetch` errors into an actionable message.
 */
export function uploadErrorMessage(err, fallback = 'The file could not be uploaded. Try again.') {
  if (err instanceof TypeError || /failed to fetch/i.test(err?.message || '')) {
    return 'Upload failed before reaching the server (the file may exceed the server proxy limit or the connection was interrupted). Try a smaller file under 1 MB.'
  }
  return err?.message || fallback
}
