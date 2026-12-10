import { useCallback, useEffect, useRef, useState } from "react"
import axios from "axios"
import { toast } from "@/store/toast"
import type { VoiceWarmResult } from "@/types"
import { startLiveDictation, type LiveDictation } from "./liveDictation"

/** What a note editor needs to dictate (the desktop app's data owners pass it; see useDictationSource). */
export interface DictationSource {
  /** Recording started: the backend loads the model meanwhile, and says whether it's downloaded. */
  warm: () => Promise<VoiceWarmResult>
  transcribe: (audio: Blob) => Promise<string>
  /** The live model's socket (see liveDictation.ts), used when warm says the chosen model is live. */
  openLive?: () => WebSocket
  /** Opens Settings → Voice; left out where there's no settings page (a sticky's window). */
  openSettings?: () => void
}

export type DictationState = "idle" | "starting" | "recording" | "transcribing"

/** The backend refuses more than 5 minutes; stop a little before. */
export const MAX_RECORDING_SECONDS = 295
/** A click and an immediate second click: nothing to transcribe. */
const MIN_RECORDING_MS = 600
const MIME_TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm"]

const MISSING_MODEL = "The voice model isn't downloaded yet."

function microphoneError(error: unknown) {
  const name = error instanceof DOMException ? error.name : ""
  if (name === "NotAllowedError" || name === "SecurityError") return "Flux isn't allowed to use the microphone."
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone found."
  if (name === "NotReadableError") return "The microphone is in use by another app, or isn't working."
  return "Couldn't start the microphone."
}

function transcriptionError(error: unknown): { message: string; missingModel: boolean } {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { detail?: string; code?: string } | undefined
    if (data?.code === "model_missing") return { message: MISSING_MODEL, missingModel: true }
    if (data?.detail) return { message: data.detail, missingModel: false }
    if (error.code === "ECONNABORTED") return { message: "Dictation took too long. Try a shorter recording.", missingModel: false }
    return { message: "Couldn't reach Flux to transcribe.", missingModel: false }
  }
  return { message: error instanceof Error ? error.message : "Dictation failed.", missingModel: false }
}

/**
 * Speech to text from the microphone, with the model chosen in Settings → Voice:
 * - Whisper (Accurate, Fast): record, then transcribe on stop; `onText` gets the whole text.
 * - Live: words come while the user speaks. `onPreview` gets the words not settled yet (shown dimmed, ""
 *   clears them) and `onText` each settled part, which after the first starts with its space or punctuation.
 * One dictation at a time. Unmounting (the note closed or switched) stops the microphone and drops anything
 * still on its way.
 */
export function useDictation(
  source: DictationSource | undefined,
  onText: (text: string) => void,
  onPreview?: (text: string) => void,
) {
  const [state, setState] = useState<DictationState>("idle")
  const [seconds, setSeconds] = useState(0)
  const [live, setLive] = useState(false)

  const sourceRef = useRef(source)
  const onTextRef = useRef(onText)
  const onPreviewRef = useRef(onPreview)
  useEffect(() => {
    sourceRef.current = source
    onTextRef.current = onText
    onPreviewRef.current = onPreview
  })

  const stateRef = useRef<DictationState>("idle")
  const recorder = useRef<MediaRecorder | null>(null)
  const liveSession = useRef<LiveDictation | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const startedAt = useRef(0)
  const timer = useRef<number | null>(null)
  const cancelled = useRef(false)
  // Stop asked for while starting (a held dictation key let go before the microphone was ready).
  const stopRequested = useRef(false)
  const disposed = useRef(false)

  const set = useCallback((next: DictationState) => {
    stateRef.current = next
    if (!disposed.current) setState(next)
  }, [])

  const release = useCallback(() => {
    if (timer.current !== null) window.clearInterval(timer.current)
    timer.current = null
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
  }, [])

  const showError = useCallback((message: string, missingModel = false) => {
    if (disposed.current) return
    const open = sourceRef.current?.openSettings
    if (missingModel) {
      toast.error(
        open ? `${MISSING_MODEL} Download it in Settings → Voice.` : `${MISSING_MODEL} Download it in Flux's Settings → Voice.`,
        open ? { label: "Open Settings", run: open } : undefined,
      )
    } else {
      toast.error(message)
    }
  }, [])

  const finish = useCallback(
    async (audio: Blob, duration: number) => {
      const current = sourceRef.current
      if (cancelled.current || !current || duration < MIN_RECORDING_MS || audio.size === 0) {
        set("idle")
        return
      }
      set("transcribing")
      try {
        const text = (await current.transcribe(audio)).trim()
        if (disposed.current) return
        if (text) onTextRef.current(text)
        else toast.error("Didn't catch any words. Try again a little closer to the microphone.")
      } catch (error) {
        const { message, missingModel } = transcriptionError(error)
        showError(message, missingModel)
      } finally {
        set("idle")
      }
    },
    [set, showError],
  )

  const stop = useCallback(() => {
    if (stateRef.current === "starting") {
      stopRequested.current = true
      return
    }
    if (stateRef.current !== "recording") return
    if (liveSession.current) {
      set("transcribing")
      liveSession.current.stop()
    } else {
      recorder.current?.stop()
    }
  }, [set])

  const cancel = useCallback(() => {
    cancelled.current = true
    liveSession.current?.cancel()
    if (stateRef.current === "recording") recorder.current?.stop()
  }, [])

  const startTimer = useCallback(() => {
    startedAt.current = performance.now()
    setSeconds(0)
    timer.current = window.setInterval(() => {
      const elapsed = Math.floor((performance.now() - startedAt.current) / 1000)
      setSeconds(elapsed)
      if (elapsed >= MAX_RECORDING_SECONDS) stop()
    }, 250)
  }, [stop])

  /** The live model: words come back while the user speaks. */
  const startLive = useCallback(
    async (openLive: () => WebSocket, mic: MediaStream) => {
      stream.current = mic
      setLive(true)
      const preview = (text: string) => {
        if (!disposed.current) onPreviewRef.current?.(text)
      }
      const session = await startLiveDictation(openLive(), mic, {
        onPartial: preview,
        onFinal: (text) => {
          preview("")
          if (!disposed.current && text.trim()) onTextRef.current(text)
        },
        onEnd: (error) => {
          liveSession.current = null
          preview("")
          release()
          if (error) showError(error)
          set("idle")
        },
      })
      // It ended while starting (the audio couldn't start, say): onEnd has run.
      if (stateRef.current === "idle") return
      if (cancelled.current || disposed.current) {
        session.cancel()
        return
      }
      liveSession.current = session
      set("recording")
      startTimer()
      if (stopRequested.current) stop()
    },
    [release, set, showError, startTimer, stop],
  )

  const start = useCallback(async () => {
    const current = sourceRef.current
    if (!current || stateRef.current !== "idle") return
    cancelled.current = false
    stopRequested.current = false
    set("starting")

    const [warm, media] = await Promise.allSettled([
      current.warm(),
      navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      }),
    ])
    const mic = media.status === "fulfilled" ? media.value : null
    if (disposed.current || cancelled.current) {
      mic?.getTracks().forEach((track) => track.stop())
      set("idle")
      return
    }
    if (warm.status === "fulfilled" && !warm.value.ready) {
      mic?.getTracks().forEach((track) => track.stop())
      showError(MISSING_MODEL, true)
      set("idle")
      return
    }
    if (!mic) {
      showError(microphoneError(media.status === "rejected" ? media.reason : null))
      set("idle")
      return
    }
    if (warm.status === "fulfilled" && warm.value.live && current.openLive) {
      await startLive(current.openLive, mic)
      return
    }

    setLive(false)
    stream.current = mic
    const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type))
    const rec = new MediaRecorder(mic, { mimeType, audioBitsPerSecond: 32_000 })
    const chunks: Blob[] = []
    rec.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    rec.onstop = () => {
      const duration = performance.now() - startedAt.current
      release()
      recorder.current = null
      void finish(new Blob(chunks, { type: rec.mimeType || mimeType || "audio/webm" }), duration)
    }
    recorder.current = rec
    rec.start()
    set("recording")
    startTimer()
    if (stopRequested.current) stop()
  }, [finish, release, set, showError, startLive, startTimer, stop])

  /** The mic button and /dictate: start, or stop and transcribe. (The dictation key: dictationKey.ts.) */
  const toggle = useCallback(() => {
    if (stateRef.current === "idle") void start()
    else if (stateRef.current === "recording") stop()
  }, [start, stop])

  useEffect(() => {
    disposed.current = false
    return () => {
      disposed.current = true
      cancelled.current = true
      liveSession.current?.cancel()
      if (recorder.current?.state === "recording") recorder.current.stop()
      release()
    }
  }, [release])

  /** The state now, without waiting for a render (for key handlers). */
  const getState = useCallback(() => stateRef.current, [])

  return { state, seconds, live, toggle, start, stop, cancel, getState, available: !!source }
}

export function formatSeconds(total: number) {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

/**
 * Dictated text after `before` (the character left of the cursor): a space between it and the previous
 * word. Live dictation's later parts bring their own space or punctuation (" board", ". Then"): kept, but no
 * second space.
 */
export function spacedDictation(before: string, text: string) {
  const touching = before !== "" && !/\s/.test(before)
  if (/^\s/.test(text)) return touching ? text : text.trimStart()
  if (/^[.,;:!?)]/.test(text)) return text
  return touching ? ` ${text}` : text
}
