import { api } from "./api"
import type { VoiceInfo, VoiceModel, VoiceWarmResult } from "@/types"

/** Dictation (desktop app only). */
export const getVoice = () => api.get<VoiceInfo>(`/ai/voice/`).then(r => r.data)

export const updateVoice = (data: { model?: VoiceModel["id"]; extra_terms?: string }) =>
  api.patch<VoiceInfo>(`/ai/voice/`, data).then(r => r.data)

export const downloadModel = (id: VoiceModel["id"]) =>
  api.post<VoiceModel>(`/ai/voice/models/${id}/`).then(r => r.data)

export const removeModel = (id: VoiceModel["id"]) => api.delete(`/ai/voice/models/${id}/`)

/** Live dictation's socket (apps/ai/voice_socket.py), on the page's own host; the desktop shell adds its
 * token to the handshake. */
export const openLiveDictation = () => {
  const url = new URL("/api/v1/ai/voice/live/", window.location.href)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  return new WebSocket(url)
}

export const warm = () => api.post<VoiceWarmResult>(`/ai/voice/warm/`).then(r => r.data)

/** The recording goes as the raw body. Whisper's own failure comes back as {"error"} with a 200 (the answer
 * streams, see apps/ai/api/v1/voice.py), so it's thrown here like any other. */
export const transcribe = (audio: Blob) =>
  api
    .post<{ text?: string; error?: string }>(`/ai/voice/transcribe/`, audio, {
      headers: { "Content-Type": audio.type || "application/octet-stream" },
      timeout: 120_000,
    })
    .then(r => {
      if (r.data.error) throw new Error(r.data.error)
      return r.data.text ?? ""
    })
