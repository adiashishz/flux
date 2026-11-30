import { describe, expect, it } from "vitest"
import { previewText } from "./notePreview"

describe("previewText", () => {
  it("passes plain text through", () => {
    expect(previewText("  Compare tiers across tools ")).toBe("Compare tiers across tools")
    expect(previewText(undefined)).toBe("")
  })

  it("extracts the words from a TipTap doc stored as the preview", () => {
    const doc = JSON.stringify({
      type: "doc",
      content: [
        { type: "heading", content: [{ type: "text", text: "Todo" }] },
        { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Fix the table" }] }] }] },
      ],
    })
    expect(previewText(doc)).toBe("Todo Fix the table")
  })

  it("hides JSON that was cut off mid-way", () => {
    expect(previewText('{"type":"doc","content":[{"type":"paragraph","content":[{"type":"te')).toBe("")
  })

  it("keeps text that only looks like JSON", () => {
    expect(previewText("{not json} braces in a note")).toBe("{not json} braces in a note")
  })
})
