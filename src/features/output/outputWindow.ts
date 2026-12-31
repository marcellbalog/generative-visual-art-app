import { OUTPUT_WINDOW_NAME } from './channel'

const OUTPUT_WIDTH = 1280
const OUTPUT_HEIGHT = 720

interface ScreenDetailedLike {
  availLeft: number
  availTop: number
  availWidth: number
  availHeight: number
  isInternal?: boolean
}

interface ScreenDetailsLike {
  currentScreen: ScreenDetailedLike
  screens: ScreenDetailedLike[]
}

type WindowWithScreenDetails = Window & {
  getScreenDetails?: () => Promise<ScreenDetailsLike>
}

let outputWin: Window | null = null

function outputUrl(): string {
  const url = new URL(window.location.href)
  url.searchParams.set('output', '1')
  url.hash = ''
  return url.toString()
}

/**
 * When the Window Management API is available and a second display is attached,
 * move the freshly opened output window onto that display. Permission prompts
 * and unsupported browsers are handled silently — the window simply stays put.
 */
async function placeOnSecondaryScreen(win: Window) {
  const extended = (window.screen as Screen & { isExtended?: boolean }).isExtended
  const w = window as WindowWithScreenDetails
  if (!extended || typeof w.getScreenDetails !== 'function') return
  try {
    const details = await w.getScreenDetails()
    const target =
      details.screens.find((s) => s !== details.currentScreen && s.isInternal === false) ??
      details.screens.find((s) => s !== details.currentScreen)
    if (!target) return
    const width = Math.min(OUTPUT_WIDTH, target.availWidth)
    const height = Math.min(OUTPUT_HEIGHT, target.availHeight)
    win.moveTo(
      target.availLeft + Math.max(0, Math.round((target.availWidth - width) / 2)),
      target.availTop + Math.max(0, Math.round((target.availHeight - height) / 2)),
    )
    win.resizeTo(width, height)
    win.focus()
  } catch {
    // Screen details permission denied or unavailable.
  }
}

/** Opens (or focuses) the clean output window that mirrors the studio's artwork. */
export function openOutputWindow(): boolean {
  if (outputWin && !outputWin.closed) {
    try {
      outputWin.focus()
    } catch {
      // ignore
    }
    void placeOnSecondaryScreen(outputWin)
    return true
  }
  const features = `popup=yes,width=${OUTPUT_WIDTH},height=${OUTPUT_HEIGHT}`
  const win = window.open(outputUrl(), OUTPUT_WINDOW_NAME, features)
  if (!win) return false
  outputWin = win
  void placeOnSecondaryScreen(win)
  return true
}
