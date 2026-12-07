import { describe, expect, it } from "vitest"
import { isBoardPath, startRedirect } from "./startPage"
import { shortcutGroups } from "./shortcuts"
import { TOOLS } from "@/features/canvas/components/ToolBar"

describe("startRedirect", () => {
  it("goes to the last board only when asked to", () => {
    expect(startRedirect("last-board", "/boards/abc")).toBe("/boards/abc")
    expect(startRedirect("home", "/boards/abc")).toBeNull()
    expect(startRedirect("last-board", null)).toBeNull()
  })

  it("accepts workspace boards and canvases but nothing else", () => {
    expect(startRedirect("last-board", "/workspaces/w1/boards/b1")).toBe("/workspaces/w1/boards/b1")
    expect(startRedirect("last-board", "/boards/b1/canvas/c1")).toBe("/boards/b1/canvas/c1")
    expect(startRedirect("last-board", "/settings")).toBeNull()
    expect(startRedirect("last-board", "https://example.com/boards/x")).toBeNull()
  })

  it("knows a board path", () => {
    expect(isBoardPath("/dashboard")).toBe(false)
    expect(isBoardPath("/workspaces/w1")).toBe(false)
  })
})

describe("shortcutGroups", () => {
  it("uses the platform's modifier keys", () => {
    const mac = shortcutGroups(true).flatMap((g) => g.shortcuts)
    const other = shortcutGroups(false).flatMap((g) => g.shortcuts)
    expect(mac.find((s) => s.label === "Search")?.keys).toEqual(["⌘", "K"])
    expect(other.find((s) => s.label === "Search")?.keys).toEqual(["Ctrl", "K"])
    expect(other.find((s) => s.label === "Redo")?.keys).toEqual(["Ctrl", "Shift", "Z"])
  })

  it("lists every canvas tool key", () => {
    const canvas = shortcutGroups(false).find((g) => g.title === "Canvas")!
    for (const tool of TOOLS) expect(canvas.shortcuts).toContainEqual({ label: tool.label, keys: [tool.key] })
  })
})
