import { toPng, toSvg } from "html-to-image"
import type { Rect } from "@xyflow/react"

export type ExportFormat = "png" | "svg"

const PADDING = 48
/** Longest side of an exported image, before the PNG's 2× pixel ratio. */
const MAX_SIDE = 6000

/** A file name from the card title: "System architecture v2" → "system-architecture-v2.png". */
export function exportFileName(title: string, format: ExportFormat) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 80)
  return `${base || "canvas"}.${format}`
}

/** The size and transform that frame `bounds` with padding, shrunk if the drawing is huge. */
export function exportFrame(bounds: Rect) {
  const width = bounds.width + PADDING * 2
  const height = bounds.height + PADDING * 2
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  return {
    width: Math.ceil(width * scale),
    height: Math.ceil(height * scale),
    transform: `translate(${(PADDING - bounds.x) * scale}px, ${(PADDING - bounds.y) * scale}px) scale(${scale})`,
  }
}

/**
 * Renders the whole drawing (not just what's on screen) to an image and downloads it. Selection
 * outlines, handles and the minimap are left out; the background is the canvas colour of the current theme.
 */
export async function exportCanvas(viewportEl: HTMLElement, bounds: Rect, format: ExportFormat, title: string) {
  const frame = exportFrame(bounds)
  const background = getComputedStyle(document.documentElement).getPropertyValue("--color-canvas").trim() || "#ffffff"
  const options = {
    width: frame.width,
    height: frame.height,
    backgroundColor: background,
    pixelRatio: format === "png" ? 2 : 1,
    style: { width: `${frame.width}px`, height: `${frame.height}px`, transform: frame.transform },
    filter: (node: Node) =>
      !(node instanceof HTMLElement && (node.classList.contains("react-flow__handle") || node.classList.contains("react-flow__resize-control"))),
  }
  viewportEl.classList.add("canvas-exporting")
  try {
    const url = format === "png" ? await toPng(viewportEl, options) : await toSvg(viewportEl, options)
    const link = document.createElement("a")
    link.href = url
    link.download = exportFileName(title, format)
    link.click()
  } finally {
    viewportEl.classList.remove("canvas-exporting")
  }
}
