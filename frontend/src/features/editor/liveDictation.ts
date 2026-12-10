/**
 * Live dictation (desktop app, the live voice model): the microphone goes to the backend as it's captured,
 * and the words come back while the user speaks (apps/ai/voice_socket.py).
 *
 * An AudioWorklet takes the microphone at 16 kHz; pieces of 0.1 s go over the socket as float32. Pieces
 * captured before the socket opens wait for it, so nothing said while the model loads is lost. The server
 * sends "partial" (words not settled yet, shown dimmed) and "final" (settled, they go in the note) events;
 * a stop sends the rest as a final, then "done".
 */

export const LIVE_SAMPLE_RATE = 16000
const PIECE_SAMPLES = LIVE_SAMPLE_RATE / 10
/** The rest of the words come within a second of a stop; past this the session is given up. */
const DONE_TIMEOUT_MS = 10_000

const WORKLET = `
class FluxCapture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (channel) this.port.postMessage(channel.slice(0))
    return true
  }
}
registerProcessor("flux-capture", FluxCapture)
`
let workletUrl: string | null = null
const workletModule = () => (workletUrl ??= URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })))

type LiveEvent =
  | { type: "ready" }
  | { type: "partial"; text: string }
  | { type: "final"; text: string }
  | { type: "error"; message: string }
  | { type: "done" }

export interface LiveHandlers {
  /** The words not settled yet ("" clears them). */
  onPartial: (text: string) => void
  /** Settled words for the note. After the first, they start with their space or punctuation. */
  onFinal: (text: string) => void
  /** The session is over: null after a stop or cancel, else what went wrong. Called once. */
  onEnd: (error: string | null) => void
}

export interface LiveDictation {
  /** Stop listening; the last words follow as a final, then onEnd(null). */
  stop: () => void
  /** Stop at once: words not settled yet are dropped. */
  cancel: () => void
}

/** Collects the worklet's 128-sample frames into pieces of PIECE_SAMPLES. */
export function pieceCollector(send: (piece: Float32Array) => void) {
  let piece = new Float32Array(PIECE_SAMPLES)
  let filled = 0
  return {
    add(frame: Float32Array) {
      let offset = 0
      while (offset < frame.length) {
        const count = Math.min(PIECE_SAMPLES - filled, frame.length - offset)
        piece.set(frame.subarray(offset, offset + count), filled)
        filled += count
        offset += count
        if (filled === PIECE_SAMPLES) {
          send(piece)
          piece = new Float32Array(PIECE_SAMPLES)
          filled = 0
        }
      }
    },
    /** Sends what's collected so far, if anything. */
    flush() {
      if (filled) send(piece.slice(0, filled))
      filled = 0
    },
  }
}

export async function startLiveDictation(
  socket: WebSocket,
  mic: MediaStream,
  handlers: LiveHandlers,
): Promise<LiveDictation> {
  let ended = false
  let opened = false
  let capturing = true
  let doneTimer: number | undefined
  let context: AudioContext | null = null
  let source: MediaStreamAudioSourceNode | null = null
  let node: AudioWorkletNode | null = null
  const waiting: (ArrayBuffer | string)[] = []

  const send = (data: ArrayBuffer | string) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(data)
    else if (socket.readyState === WebSocket.CONNECTING) waiting.push(data)
  }
  const collector = pieceCollector((piece) => send(piece.buffer as ArrayBuffer))

  const stopCapture = () => {
    if (!capturing) return
    capturing = false
    if (node) node.port.onmessage = null
    source?.disconnect()
    node?.disconnect()
    void context?.close().catch(() => {})
    mic.getTracks().forEach((track) => track.stop())
  }

  const end = (error: string | null) => {
    if (ended) return
    ended = true
    window.clearTimeout(doneTimer)
    stopCapture()
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null
    if (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN) socket.close()
    handlers.onEnd(error)
  }

  socket.binaryType = "arraybuffer"
  socket.onopen = () => {
    opened = true
    for (const data of waiting.splice(0)) socket.send(data)
  }
  socket.onmessage = (message) => {
    let event: LiveEvent
    try {
      event = JSON.parse(String(message.data))
    } catch {
      return
    }
    if (event.type === "partial") handlers.onPartial(event.text)
    else if (event.type === "final") handlers.onFinal(event.text)
    else if (event.type === "error") end(event.message)
    else if (event.type === "done") end(null)
  }
  socket.onclose = () =>
    end(opened ? "Live dictation stopped unexpectedly. Try again." : "Couldn't reach Flux for live dictation.")

  const controller: LiveDictation = {
    stop() {
      if (ended || !capturing) return
      collector.flush()
      stopCapture()
      send(JSON.stringify({ type: "stop" }))
      doneTimer = window.setTimeout(() => end("Dictation didn't finish. Try again."), DONE_TIMEOUT_MS)
    },
    cancel() {
      end(null)
    },
  }

  try {
    context = new AudioContext({ sampleRate: LIVE_SAMPLE_RATE })
    await context.audioWorklet.addModule(workletModule())
    if (ended) return controller
    source = context.createMediaStreamSource(mic)
    node = new AudioWorkletNode(context, "flux-capture")
    node.port.onmessage = (message: MessageEvent<Float32Array>) => {
      if (capturing) collector.add(message.data)
    }
    source.connect(node)
    // Connected through to the output so the browser keeps running it; the worklet outputs silence.
    node.connect(context.destination)
  } catch {
    end("Couldn't start the microphone.")
  }
  return controller
}
