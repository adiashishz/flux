import { describe, expect, it } from "vitest"
import { createDictationKey, HOLD_MS, isDictationKey } from "./dictationKey"
import type { DictationState } from "./useDictation"

function setup(initial: DictationState = "idle") {
  let state = initial
  let time = 0
  const calls: string[] = []
  const key = createDictationKey(
    {
      state: () => state,
      start: () => {
        calls.push("start")
        state = "recording"
      },
      stop: () => {
        calls.push("stop")
        state = "idle"
      },
    },
    () => time,
  )
  return {
    key,
    calls,
    wait: (ms: number) => (time += ms),
    set: (next: DictationState) => (state = next),
  }
}

describe("createDictationKey", () => {
  it("tap starts, a second tap stops", () => {
    const t = setup()
    t.key.down(false)
    t.wait(120)
    t.key.up()
    expect(t.calls).toEqual(["start"])
    t.wait(5000)
    t.key.down(false)
    t.wait(100)
    t.key.up()
    expect(t.calls).toEqual(["start", "stop"])
  })

  it("hold talks while held and stops on release", () => {
    const t = setup()
    t.key.down(false)
    t.wait(HOLD_MS + 2000)
    t.key.up()
    expect(t.calls).toEqual(["start", "stop"])
  })

  it("ignores the key repeating while held", () => {
    const t = setup()
    t.key.down(false)
    for (let i = 0; i < 20; i++) {
      t.wait(50)
      t.key.down(true)
    }
    t.key.up()
    expect(t.calls).toEqual(["start", "stop"])
  })

  it("does nothing while starting or finishing", () => {
    const t = setup("transcribing")
    t.key.down(false)
    t.key.up()
    t.set("starting")
    t.key.down(false)
    t.key.up()
    expect(t.calls).toEqual([])
  })

  it("a release without a press it started does nothing", () => {
    const t = setup("recording")
    t.key.up()
    expect(t.calls).toEqual([])
  })
})

describe("isDictationKey", () => {
  const key = { code: "KeyD", ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }

  it("is Ctrl+Shift+D, or ⌘⇧D on a Mac", () => {
    expect(isDictationKey(key, false)).toBe(true)
    expect(isDictationKey({ ...key, ctrlKey: false, metaKey: true }, true)).toBe(true)
    expect(isDictationKey(key, true)).toBe(false)
  })

  it("needs exactly those modifiers", () => {
    expect(isDictationKey({ ...key, shiftKey: false }, false)).toBe(false)
    expect(isDictationKey({ ...key, altKey: true }, false)).toBe(false)
    expect(isDictationKey({ ...key, metaKey: true }, false)).toBe(false)
    expect(isDictationKey({ ...key, code: "KeyM" }, false)).toBe(false)
  })
})
