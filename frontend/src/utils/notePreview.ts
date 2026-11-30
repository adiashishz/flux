interface JSONNode {
  type?: string
  text?: string
  content?: JSONNode[]
}

const BLOCKS = new Set(["paragraph", "heading", "listItem", "taskItem", "blockquote", "codeBlock"])

/**
 * Some older cards stored the editor's JSON in `content_preview` instead of plain text.
 * Show the words, not the JSON: if the value is a TipTap doc, pull its text out.
 */
export function previewText(value: string | null | undefined, max = 200): string {
  const raw = value?.trim() ?? ""
  if (!raw.startsWith("{")) return raw
  let doc: JSONNode
  try {
    doc = JSON.parse(raw)
  } catch {
    // Truncated JSON (the preview is cut at 200 chars) — no readable text to recover.
    return raw.startsWith('{"type":"doc"') ? "" : raw
  }
  if (doc?.type !== "doc") return raw
  const parts: string[] = []
  const walk = (node: JSONNode) => {
    if (node.text) parts.push(node.text)
    node.content?.forEach(walk)
    if (node.type && BLOCKS.has(node.type)) parts.push(" ")
  }
  walk(doc)
  return parts.join("").replace(/\s+/g, " ").trim().slice(0, max)
}
