import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SUCCESS_TOAST_MS, toast, useToastStore } from "./toast"

describe("toast store", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    useToastStore.setState({ toasts: [] })
    vi.useRealTimers()
  })

  it("hides success toasts after 5s", () => {
    toast.success("Board created")
    expect(useToastStore.getState().toasts).toHaveLength(1)
    vi.advanceTimersByTime(SUCCESS_TOAST_MS)
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it("keeps errors until dismissed", () => {
    const id = toast.error("Couldn't save")
    vi.advanceTimersByTime(SUCCESS_TOAST_MS * 3)
    expect(useToastStore.getState().toasts).toHaveLength(1)
    toast.dismiss(id)
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it("shows a repeated message once", () => {
    toast.error("Couldn't save")
    toast.error("Couldn't save")
    expect(useToastStore.getState().toasts).toHaveLength(1)
  })

  it("keeps at most three", () => {
    for (const n of [1, 2, 3, 4]) toast.error(`Error ${n}`)
    expect(useToastStore.getState().toasts.map((t) => t.message)).toEqual(["Error 2", "Error 3", "Error 4"])
  })
})
