import { AiConfigError } from "./provider";
import { KeyedError } from "@/i18n/errors";
import type { MessageKey } from "@/i18n";

// 4 Mo : reste sous la limite de corps de requête des fonctions Vercel (4,5 Mo).
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

const ALLOWED_TYPE =
  /^(audio\/(webm|ogg|mpeg|mp3|mp4|x-m4a|m4a|wav|x-wav|wave|aac|flac)|video\/(webm|mp4))(;.*)?$/i;

/** Retourne la clé du message d'erreur, ou null si le fichier est acceptable. */
export function validateAudio(file: unknown): MessageKey | null {
  if (!(file instanceof Blob)) return "api.audio_missing";
  if (file.size === 0) return "api.audio_empty";
  if (file.size > MAX_AUDIO_BYTES) return "api.audio_too_big";
  if (!ALLOWED_TYPE.test(file.type)) return "api.audio_format";
  return null;
}

/**
 * Transcription via un service compatible OpenAI (/audio/transcriptions).
 * STT_* est facultatif : par défaut on réutilise AI_BASE_URL et AI_API_KEY.
 */
export async function transcribeAudio(file: Blob, filename: string): Promise<string> {
  const baseUrl = (process.env.STT_BASE_URL || process.env.AI_BASE_URL)?.replace(/\/+$/, "");
  const apiKey = process.env.STT_API_KEY || process.env.AI_API_KEY;
  const model = process.env.STT_MODEL;
  if (!baseUrl || !apiKey || !model) {
    throw new AiConfigError("Transcription non configurée (STT_MODEL, AI_BASE_URL, AI_API_KEY).");
  }

  const form = new FormData();
  form.append("file", file, filename);
  form.append("model", model);
  form.append("response_format", "json");
  form.append("temperature", "0");

  const res = await fetch(`${baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new AiConfigError("Clé API refusée par le service de transcription.");
    if (res.status === 429) throw new KeyedError("api.stt_rate_limited");
    throw new KeyedError("api.stt_error", { status: res.status });
  }
  const json = await res.json();
  const text = typeof json?.text === "string" ? json.text.trim() : "";
  if (!text) throw new KeyedError("api.stt_no_speech");
  return text;
}
