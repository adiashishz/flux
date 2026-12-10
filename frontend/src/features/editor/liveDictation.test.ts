import { describe, expect, it } from "vitest"
import { LIVE_SAMPLE_RATE, pieceCollector } from "./liveDictation"

const PIECE = LIVE_SAMPLE_RATE / 10

describe("pieceCollector", () => {
  it("sends 0.1 s pieces from the worklet's small frames, in order", () => {
    const sent: Float32Array[] = []
    const collector = pieceCollector((piece) => sent.push(piece))
    let next = 0
    for (let i = 0; i < 26; i++) collector.add(Float32Array.from({ length: 128 }, () => next++)) // 3328 samples
    expect(sent.map((piece) => piece.length)).toEqual([PIECE, PIECE])
    expect(sent[0][0]).toBe(0)
    expect(sent[1][0]).toBe(PIECE)
    expect(sent[1][PIECE - 1]).toBe(2 * PIECE - 1)
  })

  it("flushes what's left on stop, once", () => {
    const sent: Float32Array[] = []
    const collector = pieceCollector((piece) => sent.push(piece))
    collector.add(new Float32Array(PIECE + 100))
    collector.flush()
    collector.flush()
    expect(sent.map((piece) => piece.length)).toEqual([PIECE, 100])
  })

  it("doesn't reuse a piece it has sent", () => {
    const sent: Float32Array[] = []
    const collector = pieceCollector((piece) => sent.push(piece))
    collector.add(new Float32Array(PIECE).fill(1))
    collector.add(new Float32Array(PIECE).fill(2))
    expect(sent[0][0]).toBe(1)
    expect(sent[1][0]).toBe(2)
  })
})
